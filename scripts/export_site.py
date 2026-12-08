"""
Data for the public landing page (web/site/), aggregated so that no per-user record ships.

    python scripts/export_site.py

Writes web/site/public/data/:
    galaxy.json   the GNN layout as a grid of density cells. Each cell holds a user count,
                  users per community, mean retweet rate and mean prediction. Cells with
                  fewer than MIN_CELL users are dropped. The page scatters dots inside each
                  cell at random, so dot positions are illustrative and cell totals are real.
    results.json  3-seed Phase 1 metrics and single-feature AUCs
    model.onnx    the GAT used by the app's what-if (weights only)
    model.json    its input scaler, without the reference ego networks kept for parity checks
"""

from __future__ import annotations

import json
import os
import shutil

import numpy as np
import pyarrow.parquet as pq

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.environ.get("GG_DATA", os.path.join(ROOT, "data"))
WEB = os.path.join(ROOT, "web", "public", "data")
OUT = os.path.join(ROOT, "web", "site", "public", "data")
RESULTS = os.path.join(ROOT, "results", "phase1_full.json")

GRID = 112          # cells per side
MIN_CELL = 5        # smallest cell published
N_COMM = 8          # communities coloured individually; the rest are "other"


def main():
    os.makedirs(OUT, exist_ok=True)
    tbl = pq.read_table(os.path.join(DATA, "galaxy", "points.parquet"),
                        columns=["x_gnn", "y_gnn", "community", "label_rate", "pred"])
    t = {c: tbl.column(c).to_numpy() for c in tbl.column_names}

    # Same robust framing as the app: 0.5th to 99.5th percentile, square aspect.
    x, y = t["x_gnn"], t["y_gnn"]
    lo = np.array([np.percentile(x, 0.5), np.percentile(y, 0.5)])
    hi = np.array([np.percentile(x, 99.5), np.percentile(y, 99.5)])
    span = (hi - lo).max()
    centre = (lo + hi) / 2
    u = (x - centre[0]) / span + 0.5
    v = (y - centre[1]) / span + 0.5
    # The few users outside the frame are left out of the map rather than piled on its edge.
    inside = (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
    cell = np.where(inside, np.floor(v * GRID) * GRID + np.floor(u * GRID), GRID * GRID).astype(np.int64)

    ids, sizes = np.unique(t["community"], return_counts=True)
    order = ids[np.argsort(-sizes)]
    rank = {int(c): i for i, c in enumerate(order)}
    cr = np.array([min(rank[int(c)], N_COMM) for c in t["community"]], np.int64)  # N_COMM = other

    n = np.bincount(cell, minlength=GRID * GRID + 1)[:GRID * GRID]
    by_comm = np.zeros((GRID * GRID + 1, N_COMM + 1), np.int64)
    np.add.at(by_comm, (cell, cr), 1)
    rt = np.bincount(cell, weights=t["label_rate"], minlength=GRID * GRID + 1)
    pr = np.bincount(cell, weights=t["pred"], minlength=GRID * GRID + 1)
    keep = np.flatnonzero(n >= MIN_CELL)

    comms = []
    for i, c in enumerate(order[:N_COMM]):
        m = t["community"] == c
        comms.append({"rank": i + 1, "users": int(m.sum()),
                      "retweet_rate": round(float(t["label_rate"][m].mean()), 3)})

    galaxy = {
        "grid": GRID, "min_cell": MIN_CELL, "users": int(len(t["pred"])),
        "users_shown": int(n[keep].sum()), "communities_total": int(len(ids)),
        "communities": comms,
        # Parallel arrays, one entry per published cell.
        "cell": keep.tolist(),
        "n": n[keep].tolist(),
        "comm": by_comm[keep].tolist(),
        "retweet": np.round(rt[keep] / n[keep], 3).tolist(),
        "pred": np.round(pr[keep] / n[keep], 3).tolist(),
    }
    with open(os.path.join(OUT, "galaxy.json"), "w") as f:
        json.dump(galaxy, f, separators=(",", ":"))

    with open(RESULTS) as f:
        r = json.load(f)
    with open(os.path.join(WEB, "manifest.json")) as f:
        features = json.load(f).get("features")
    results = {
        "instances": r["meta"]["n_instances"], "positive_rate": r["meta"]["positive_rate"],
        "seeds": r["args"]["seeds"],
        "models": {k: {"auc_roc": round(a["auc_roc"], 4), "auc_roc_std": round(a["auc_roc_std"], 4),
                       "auc_pr": round(a["auc_pr"], 4), "auc_pr_std": round(a["auc_pr_std"], 4),
                       "per_seed": [round(m["auc_roc"], 4) for m in r["runs"][k]]}
                   for k, a in r["aggregate"].items()},
        "features": [{k: (round(v, 3) if isinstance(v, float) else v) for k, v in f.items()}
                     for f in (features or [])],
    }
    with open(os.path.join(OUT, "results.json"), "w") as f:
        json.dump(results, f, indent=1)

    shutil.copyfile(os.path.join(WEB, "model.onnx"), os.path.join(OUT, "model.onnx"))
    with open(os.path.join(WEB, "model.json")) as f:
        meta = json.load(f)
    meta.pop("cases", None)  # real ego networks: parity checks only, never public
    with open(os.path.join(OUT, "model.json"), "w") as f:
        json.dump(meta, f, indent=1)

    size = sum(os.path.getsize(os.path.join(OUT, p)) for p in os.listdir(OUT)) / 1e3
    print(f"{len(keep):,} cells (of {GRID * GRID:,}), {galaxy['users_shown']:,} of "
          f"{galaxy['users']:,} users in published cells; {size:.0f} kB total")


if __name__ == "__main__":
    main()
