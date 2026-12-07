"""
Phase 2: build the galaxy files.

    python scripts/phase2.py                       # DeepWalk layout only
    python scripts/phase2.py --ckpt weights/gat_seed0.pt   # + GNN layout and predictions

Outputs (data-derived, so under data/ and never committed):
    data/galaxy/points.parquet      one row per ego user
    data/galaxy/edges.parquet       friendships between ego users
    data/galaxy/communities.json    size and summary stats of each community
    results/phase2_preview.png      static picture of the galaxy (aggregate, no user ids)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))

from graph_galaxy import galaxy as G  # noqa: E402

DATA = os.environ.get("GG_DATA", os.path.join(ROOT, "data"))
PREP = os.path.join(DATA, "weibo")
OUT = os.path.join(DATA, "galaxy")
RESULTS = os.environ.get("GG_RESULTS", os.path.join(ROOT, "results"))


def preview(xy, color, title, path, cmap="tab20", vmin=None, vmax=None):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(10, 10), dpi=120)
    fig.patch.set_facecolor("#05060a")
    ax.set_facecolor("#05060a")
    ax.scatter(xy[:, 0], xy[:, 1], c=color, s=0.15, alpha=0.6, cmap=cmap, vmin=vmin,
               vmax=vmax, linewidths=0, rasterized=True)
    ax.set_title(title, color="#e8e8f0", fontsize=11)
    ax.set_xticks([]); ax.set_yticks([])
    for s in ax.spines.values():
        s.set_visible(False)
    fig.tight_layout()
    fig.savefig(path, facecolor=fig.get_facecolor())
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", default=None)
    ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(RESULTS, exist_ok=True)
    t0 = time.time()

    g = G.user_graph(PREP, OUT)
    comm = G.communities(g, OUT, seed=args.seed)
    T = G.ego_table(PREP, g, comm)
    users, inv = T["user"], T["inv"]
    G._log(f"{len(users):,} ego users")

    dw = np.load(os.path.join(PREP, "deepwalk64.npy"), mmap_mode="r")
    xy_dw = G.layout(np.asarray(dw[users]), OUT, "deepwalk", seed=args.seed)

    gnn = G.gnn_pass(PREP, args.ckpt, OUT)
    xy_gnn, pred = None, None
    if gnn is not None:
        pred = np.bincount(inv, weights=gnn["prob"], minlength=len(users)) / T["n_instances"]
        emb = G.per_user_mean(inv, len(users), gnn["emb"])
        xy_gnn = G.layout(emb, OUT, "gnn", seed=args.seed)

    # Community ids ranked by how many ego users they hold, so colour 0 is the biggest.
    ids, cnt = np.unique(T["community"], return_counts=True)
    rank = {c: r for r, c in enumerate(ids[np.argsort(-cnt)])}
    crank = np.array([rank[c] for c in T["community"]], dtype=np.int32)

    import pyarrow as pa
    import pyarrow.parquet as pq
    cols = {
        "x_deepwalk": xy_dw[:, 0], "y_deepwalk": xy_dw[:, 1],
        "community": crank, "degree": T["degree"].astype(np.int32),
        "n_instances": T["n_instances"].astype(np.int32),
        "label_rate": T["label_rate"].astype(np.float32),
        "active_frac": T["active_frac"].astype(np.float32),
    }
    if xy_gnn is not None:
        cols.update({"x_gnn": xy_gnn[:, 0], "y_gnn": xy_gnn[:, 1],
                     "pred": pred.astype(np.float32)})
    pq.write_table(pa.table(cols), os.path.join(OUT, "points.parquet"))
    # Row order is the point id the viewer uses. Raw Weibo user ids stay out of the export.

    e = G.ego_edges(g, users)
    pq.write_table(pa.table({"a": e[:, 0], "b": e[:, 1]}), os.path.join(OUT, "edges.parquet"))

    summary = []
    for c in range(min(50, len(ids))):
        m = crank == c
        s = {"community": c, "ego_users": int(m.sum()),
             "label_rate": float(T["label_rate"][m].mean()),
             "mean_degree": float(T["degree"][m].mean())}
        if pred is not None:
            s["pred"] = float(pred[m].mean())
        summary.append(s)
    stats = {"ego_users": int(len(users)), "graph_users": int(g.shape[0]),
             "graph_edges": int(g.nnz // 2), "ego_edges": int(len(e)),
             "communities_total": int(len(ids)),
             "communities_with_100plus_egos": int((cnt >= 100).sum()),
             "top_communities": summary, "has_gnn": gnn is not None,
             "seconds": round(time.time() - t0)}
    with open(os.path.join(OUT, "communities.json"), "w") as f:
        json.dump(stats, f, indent=2)

    top = np.where(crank < 20, crank, 20)
    preview(xy_dw, top, "Weibo ego users: DeepWalk layout, top-20 Leiden communities",
            os.path.join(RESULTS, "phase2_deepwalk_communities.png"))
    if xy_gnn is not None:
        preview(xy_gnn, top, "GAT embedding layout, coloured by Leiden community",
                os.path.join(RESULTS, "phase2_gnn_communities.png"))
        preview(xy_gnn, pred, "GAT embedding layout, coloured by predicted retweet probability",
                os.path.join(RESULTS, "phase2_gnn_pred.png"), cmap="magma", vmin=0, vmax=1)
    print(json.dumps({k: v for k, v in stats.items() if k != "top_communities"}, indent=2))


if __name__ == "__main__":
    main()
