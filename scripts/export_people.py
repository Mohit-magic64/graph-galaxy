"""
Phase 4: per-person ego networks with the GAT's attention, as static shards.

    python scripts/export_people.py --ckpt weights/gat_seed0.pt

Needs Phase 2 (data/galaxy/community.npy) and a trained checkpoint. Writes
web/public/data/people/ (data-derived, never committed):
    index.bin    uint32 [n_points + 1]: first record of each user (records are grouped by user)
    shard_K.bin  fixed-size records for users [K*S, (K+1)*S)
and adds a "people" block to manifest.json describing the record layout.

One record = one instance (an ego network observed during one retweet cascade):
    adj    50x50 adjacency, bit-packed, little bit order (ego is node 0)
    act    50 has-acted flags, bit-packed (the ego's own flag is always 0)
    comm   community rank of each node (65535 = none)
    pidx   galaxy point index of each node, -1 if that user is not an ego anywhere
    att    last-layer attention from the ego to each node, x65535
    roll   attention rollout from the ego through both layers, x65535
    prob   predicted probability, label = what actually happened
    vf     each node's standardised vertex features, float16 (for what-if inference)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time

import numpy as np
import torch

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))

from graph_galaxy.models import InfluenceModel  # noqa: E402
from graph_galaxy.train import WeiboBatcher  # noqa: E402
from graph_galaxy.weibo import WeiboData  # noqa: E402

DATA = os.environ.get("GG_DATA", os.path.join(ROOT, "data"))
PREP = os.path.join(DATA, "weibo")
GAL = os.path.join(DATA, "galaxy")
OUT = os.environ.get("GG_WEB_DATA", os.path.join(ROOT, "web", "public", "data"))
SHARD = 2000

S = 50


def record_dtype(d_feat: int) -> np.dtype:
    return np.dtype([
        ("adj", "u1", 316), ("act", "u1", 8), ("comm", "<u2", S), ("pidx", "<i4", S),
        ("att", "<u2", S), ("roll", "<u2", S), ("prob", "<f4"), ("label", "u1"), ("pad", "u1", 3),
        ("vf", "<f2", S * d_feat),
    ])
    # vf: each node's standardised vertex features (float16), so the browser can rebuild
    # the model input for what-if inference.


REC = record_dtype(7)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--batch", type=int, default=2048)
    ap.add_argument("--threads", type=int, default=os.cpu_count())
    ap.add_argument("--sample", type=int, default=0,
                    help="export only this many randomly chosen users (0 = all); keeps a "
                         "static deploy small, since all 199k users take about 1.2 GB")
    ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args()
    torch.set_num_threads(args.threads)
    t0 = time.time()

    ck = torch.load(args.ckpt, weights_only=False)
    cfg = ck["config"]
    assert cfg["encoder"] == "gat", "attention needs the GAT checkpoint"
    model = InfluenceModel(**cfg)
    model.load_state_dict(ck["state_dict"])
    model.eval()

    d = WeiboData(PREP)
    b = WeiboBatcher(d, use_deepwalk=cfg["use_struct_emb"])
    D = b.node_table.shape[1]
    REC = record_dtype(D)
    b.hand_scaled = ((np.asarray(d.hand) - np.asarray(ck["hand_mean"]))
                     / np.asarray(ck["hand_std"])).astype(np.float32)

    # Same user order as Phase 2's points table: sorted unique ego ids.
    egos = np.asarray(d.vid[:, 0]).astype(np.int64)
    users, inv = np.unique(egos, return_inverse=True)
    n_pts = len(users)
    point_of = np.full(int(d.vid.max()) + 1, -1, np.int32)
    point_of[users] = np.arange(n_pts, dtype=np.int32)

    comm = np.load(os.path.join(GAL, "community.npy"))
    ids, cnt = np.unique(comm[users], return_counts=True)
    rank = np.full(int(comm.max()) + 1, 65535, np.int64)
    rank[ids[np.argsort(-cnt)]] = np.arange(len(ids))
    comm_rank = np.minimum(rank[comm], 65535).astype(np.uint16)
    # Ranked exactly as Phase 2 ranks them, so colours match the galaxy.

    # Users left out of a sample get an empty record range; the app says so when clicked.
    kept = np.arange(len(inv))
    if args.sample and args.sample < n_pts:
        chosen = np.zeros(n_pts, bool)
        chosen[np.random.default_rng(args.seed).choice(n_pts, args.sample, replace=False)] = True
        kept = np.flatnonzero(chosen[inv])
    order = kept[np.argsort(inv[kept], kind="stable")]  # records grouped by user
    index = np.zeros(n_pts + 1, np.uint32)
    index[1:] = np.cumsum(np.bincount(inv[kept], minlength=n_pts))
    n_people = int((np.diff(index) > 0).sum())

    pdir = os.path.join(OUT, "people")
    os.makedirs(pdir, exist_ok=True)
    index.tofile(os.path.join(pdir, "index.bin"))
    n_shards = (n_pts + SHARD - 1) // SHARD

    with torch.no_grad():
        for k in range(n_shards):
            r0, r1 = int(index[k * SHARD]), int(index[min((k + 1) * SHARD, n_pts)])
            recs = np.zeros(r1 - r0, REC)
            for j in range(r0, r1, args.batch):
                sel = order[j:min(j + args.batch, r1)]
                srt = np.argsort(sel)
                idx = sel[srt]                         # sorted reads from the memory map
                x, adj, mask, hand, struct, y = b.make(idx)
                logit, _, (a1, a2) = model(x, adj, mask, hand, struct, return_attn=True)
                # Rollout: layer 2 has a residual, so its effective mixing is (A2 + I) / 2.
                eye = torch.eye(S).unsqueeze(0)
                roll = (0.5 * a2 + 0.5 * eye)[:, 0, :].unsqueeze(1) @ a1
                out = np.zeros(len(idx), REC)
                A = adj.numpy().astype(bool).reshape(len(idx), S * S)
                out["adj"][:, :313] = np.packbits(A, axis=1, bitorder="little")
                out["act"][:, :7] = np.packbits(x[:, :, 0].numpy() > 0.5, axis=1, bitorder="little")
                vid = np.asarray(d.vid[idx]).astype(np.int64)
                out["comm"] = comm_rank[vid]
                out["pidx"] = point_of[vid]
                out["att"] = np.round(a2[:, 0, :].numpy() * 65535).astype(np.uint16)
                out["roll"] = np.round(roll[:, 0, :].numpy().clip(0, 1) * 65535).astype(np.uint16)
                out["prob"] = torch.sigmoid(logit).numpy()
                out["label"] = y.numpy().astype(np.uint8)
                out["vf"] = x[:, :, 2:].numpy().reshape(len(idx), S * D).astype(np.float16)
                recs[j - r0 + srt] = out
                # out[i] is instance sel[srt[i]], which belongs at batch position srt[i].
            recs.tofile(os.path.join(pdir, f"shard_{k}.bin"))
            if k % 10 == 0 or k == n_shards - 1:
                print(f"  shard {k + 1}/{n_shards} ({time.time() - t0:.0f}s)", flush=True)

    mpath = os.path.join(OUT, "manifest.json")
    with open(mpath) as f:
        manifest = json.load(f)
    manifest["people"] = {
        "shard_users": SHARD, "shards": n_shards, "records": int(index[-1]),
        "ego_size": S, "record_bytes": REC.itemsize,
        "fields": {n: {"offset": REC.fields[n][1], "bytes": REC.fields[n][0].itemsize}
                   for n in REC.names if n != "pad"},
        "scale": 65535, "d_feat": int(D),
        "users_with_records": n_people, "sampled": bool(args.sample and args.sample < n_pts), "checkpoint_test_metrics": ck.get("test_metrics"),
    }
    with open(mpath, "w") as f:
        json.dump(manifest, f, indent=1)
    print(f"{n_people:,} people, {int(index[-1]):,} records, {n_shards} shards, {REC.itemsize} bytes each, "
          f"{time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
