"""
Phase 1: does the GNN beat simple baselines on real Weibo data?

    python scripts/phase1.py --prepare-only
    python scripts/phase1.py --limit 100000 --seeds 0      # quick check
    python scripts/phase1.py --seeds 0 1 2                 # full run

Writes results/phase1.json and results/phase1.md.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time

import numpy as np
import torch
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))

from graph_galaxy import weibo  # noqa: E402
from graph_galaxy.evaluate import aggregate, compute_metrics, fmt_row, pick_threshold  # noqa: E402
from graph_galaxy.models import InfluenceModel  # noqa: E402
from graph_galaxy.train import WeiboBatcher, train_model  # noqa: E402

DATA = os.environ.get("GG_DATA", os.path.join(ROOT, "data"))
RAW = os.path.join(DATA, "raw")
PREP = os.path.join(DATA, "weibo")
SAVE = None  # set from --save
OUT = os.environ.get("GG_RESULTS", os.path.join(ROOT, "results"))


def thresholded(y_va, s_va, y_te, s_te):
    return compute_metrics(y_te, s_te, pick_threshold(y_va, s_va))


def run_heuristic(d):
    # "More active friends, more likely": a one-feature ranking, no training at all.
    k = weibo.HAND_FEATURES.index("active_neighbor_frac")
    h = np.asarray(d.hand)[:, k]
    return thresholded(d.y[d.val_idx], h[d.val_idx], d.y[d.test_idx], h[d.test_idx])


def run_logreg(d, with_vertex):
    h = np.asarray(d.hand)
    if with_vertex:
        ego = np.asarray(d.vid[:, 0])
        h = np.concatenate([h, d.vertex_feature[ego]], axis=1)
    sc = StandardScaler().fit(h[d.train_idx])
    X = sc.transform(h)
    clf = LogisticRegression(max_iter=2000, class_weight="balanced")
    clf.fit(X[d.train_idx], d.y[d.train_idx])
    s = clf.predict_proba(X)[:, 1]
    return thresholded(d.y[d.val_idx], s[d.val_idx], d.y[d.test_idx], s[d.test_idx])


def run_gnn(d, encoder, seed, epochs, use_deepwalk=False):
    b = WeiboBatcher(d, use_deepwalk=use_deepwalk)
    b.fit_hand_scaler(d.train_idx)
    torch.manual_seed(seed)
    cfg = dict(d_node=b.d_node, d_hand=b.d_hand, hidden=64, layers=2,
               encoder=encoder, heads=4, dropout=0.2,
               use_instance_norm=True, use_hand=True,
               use_struct_emb=use_deepwalk, d_struct=b.d_struct, use_wide=True)
    model = InfluenceModel(**cfg)
    model, m, hist = train_model(model, b, d.train_idx, d.val_idx, d.test_idx,
                             epochs=epochs, seed=seed)
    m["epochs_run"] = len(hist)
    m["seconds"] = sum(h["seconds"] for h in hist)
    if SAVE and encoder == "gat" and not use_deepwalk:
        # Checkpoint for Phase 2: weights plus everything needed to rebuild the inputs.
        os.makedirs(os.path.dirname(SAVE), exist_ok=True)
        torch.save({"state_dict": model.state_dict(), "config": cfg,
                    "hand_mean": b.hand_mu.tolist(), "hand_std": b.hand_sd.tolist(),
                    "seed": seed, "test_metrics": m}, SAVE)
    return m


MODELS = {
    "heuristic": ("Active-friend fraction (no training)", lambda d, s, e: run_heuristic(d)),
    "logreg": ("Logistic regression, handcrafted", lambda d, s, e: run_logreg(d, False)),
    "logreg_vf": ("Logistic regression, handcrafted + ego features",
                  lambda d, s, e: run_logreg(d, True)),
    "gcn": ("GCN + handcrafted (wide & deep)", lambda d, s, e: run_gnn(d, "gcn", s, e)),
    "gat": ("GAT + handcrafted (wide & deep)", lambda d, s, e: run_gnn(d, "gat", s, e)),
    "gat_dw": ("GAT + handcrafted + DeepWalk", lambda d, s, e: run_gnn(d, "gat", s, e, True)),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prepare-only", action="store_true")
    ap.add_argument("--seeds", type=int, nargs="+", default=[0])
    ap.add_argument("--limit", type=int, default=None, help="subsample instances")
    ap.add_argument("--epochs", type=int, default=8)
    ap.add_argument("--models", nargs="+", default=list(MODELS))
    ap.add_argument("--save", default=None, help="write the GAT checkpoint here (first seed)")
    ap.add_argument("--threads", type=int, default=os.cpu_count())
    args = ap.parse_args()
    torch.set_num_threads(args.threads)
    global SAVE
    SAVE = args.save

    meta = weibo.prepare(RAW, PREP)
    print(json.dumps(meta, indent=2))
    if args.prepare_only:
        return

    os.makedirs(OUT, exist_ok=True)
    runs = {k: [] for k in args.models}
    for seed in args.seeds:
        d = weibo.WeiboData(PREP, seed=seed, limit=args.limit)
        print(f"\nseed {seed}: train {len(d.train_idx)}  val {len(d.val_idx)}  "
              f"test {len(d.test_idx)}")
        for k in args.models:
            t0 = time.time()
            m = MODELS[k][1](d, seed, args.epochs)
            runs[k].append(m)
            print(f"  {MODELS[k][0]:<48} AUC={m['auc_roc']:.4f} AP={m['auc_pr']:.4f} "
                  f"F1={m['f1']:.4f} ({time.time() - t0:.0f}s)", flush=True)

    tag = f"limit{args.limit}" if args.limit else "full"
    res = {"meta": meta, "args": vars(args), "runs": runs,
           "aggregate": {k: aggregate(v) for k, v in runs.items()}}
    with open(os.path.join(OUT, f"phase1_{tag}.json"), "w") as f:
        json.dump(res, f, indent=2)

    n = args.limit or meta["n_instances"]
    lines = [f"# Phase 1 results: Weibo ({tag})", "",
             f"{n:,} instances, ego size {meta['ego_size']}, positive rate "
             f"{meta['positive_rate']:.3f}, seeds {args.seeds}, split 75/12.5/12.5, "
             f"threshold picked on validation.", "",
             "| Model | AUC-ROC | AUC-PR | F1 | Precision | Recall |",
             "|---|---|---|---|---|---|"]
    lines += [fmt_row(MODELS[k][0], res["aggregate"][k]) for k in args.models]
    with open(os.path.join(OUT, f"phase1_{tag}.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
