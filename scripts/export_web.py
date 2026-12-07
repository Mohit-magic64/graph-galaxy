"""
Phase 3: pack the Phase 2 outputs into binary files the browser loads directly.

    python scripts/export_web.py

Writes web/public/data/ (data-derived, never committed):
    manifest.json   column names, dtypes, byte offsets, summary stats
    galaxy.bin      all point columns back to back, 4-byte aligned, little-endian
    edges.bin       friendships between ego users as CSR (indptr, indices), uint32
"""

from __future__ import annotations

import json
import os

import numpy as np
import pyarrow.parquet as pq
import scipy.sparse as sp

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.environ.get("GG_DATA", os.path.join(ROOT, "data"))
SRC = os.path.join(DATA, "galaxy")
OUT = os.environ.get("GG_WEB_DATA", os.path.join(ROOT, "web", "public", "data"))

# Cap on stored friendships per user, so a few huge hubs cannot blow up the download.
# The kept ones are the neighbours with the highest degree (the most visible links).
MAX_NEIGHBORS = 64


def write_columns(cols: dict, path: str) -> list:
    meta, off = [], 0
    with open(path, "wb") as f:
        for name, arr in cols.items():
            arr = np.ascontiguousarray(arr)
            b = arr.astype(arr.dtype.newbyteorder("<"), copy=False).tobytes()
            f.write(b)
            meta.append({"name": name, "dtype": str(arr.dtype), "offset": off,
                         "length": int(arr.shape[0])})
            off += len(b)
            pad = (-off) % 4
            f.write(b"\0" * pad)
            off += pad
    return meta


RESULTS = os.environ.get("GG_RESULTS", os.path.join(ROOT, "results"))
PREP = os.path.join(DATA, "weibo")
MODEL_LABELS = {
    "heuristic": "Active-friend share (no training)",
    "logreg": "Logistic regression",
    "logreg_vf": "Logistic regression + profile",
    "gcn": "GCN",
    "gat": "GAT",
    "gat_dw": "GAT + DeepWalk",
}


def evaluation():
    """Phase 1 test metrics, preferring the full-data run, for the in-app results panel."""
    import glob
    files = sorted(glob.glob(os.path.join(RESULTS, "phase1_*.json")),
                   key=lambda p: ("_full" not in p, -os.path.getmtime(p)))
    if not files:
        return None
    with open(files[0]) as f:
        r = json.load(f)
    rows = [{"id": k, "label": MODEL_LABELS.get(k, k), "auc_roc": a["auc_roc"],
             "auc_roc_std": a.get("auc_roc_std", 0.0), "auc_pr": a["auc_pr"], "f1": a["f1"]}
            for k, a in r["aggregate"].items()]
    return {"source": os.path.basename(files[0]), "seeds": r["args"]["seeds"],
            "limit": r["args"]["limit"], "positive_rate": r["meta"]["positive_rate"],
            "instances": r["meta"]["n_instances"], "models": rows}


def feature_insights():
    """How well each handcrafted feature ranks retweeters on its own (AUC, all instances)."""
    hp, yp = os.path.join(PREP, "hand.npy"), os.path.join(PREP, "y.npy")
    mp = os.path.join(PREP, "meta.json")
    if not (os.path.exists(hp) and os.path.exists(yp)):
        return None
    from sklearn.metrics import roc_auc_score
    h = np.load(hp, mmap_mode="r")
    y = np.load(yp)
    with open(mp) as f:
        names = json.load(f)["hand_features"]
    out = []
    for k, name in enumerate(names):
        x = np.asarray(h[:, k], dtype=np.float64)
        out.append({"feature": name, "auc": float(roc_auc_score(y, x)),
                    "mean_retweeted": float(x[y == 1].mean()),
                    "mean_not": float(x[y == 0].mean())})
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    t = pq.read_table(os.path.join(SRC, "points.parquet"))
    n = t.num_rows
    cols = {}
    for name in t.column_names:
        a = t.column(name).to_numpy()
        if name == "community":
            a = np.minimum(a, 65535).astype(np.uint16)
        elif name in ("degree",):
            a = a.astype(np.uint32)
        elif name == "n_instances":
            a = np.minimum(a, 65535).astype(np.uint16)
        else:
            a = a.astype(np.float32)
        cols[name] = a
    columns = write_columns(cols, os.path.join(OUT, "galaxy.bin"))

    e = pq.read_table(os.path.join(SRC, "edges.parquet"))
    a, b = e.column("a").to_numpy(), e.column("b").to_numpy()
    g = sp.coo_matrix((np.ones(len(a), np.float32), (a, b)), shape=(n, n)).tocsr()
    g = (g + g.T).tocsr()
    deg = cols["degree"].astype(np.int64)
    rows, keep = [], []
    indptr = np.zeros(n + 1, np.uint32)
    for i in range(n):
        nb = g.indices[g.indptr[i]:g.indptr[i + 1]]
        if len(nb) > MAX_NEIGHBORS:
            nb = nb[np.argsort(-deg[nb])[:MAX_NEIGHBORS]]
        keep.append(np.sort(nb))
        indptr[i + 1] = indptr[i] + len(nb)
    indices = np.concatenate(keep).astype(np.uint32) if keep else np.zeros(0, np.uint32)
    edge_cols = write_columns({"indptr": indptr, "indices": indices},
                              os.path.join(OUT, "edges.bin"))

    with open(os.path.join(SRC, "communities.json")) as f:
        stats = json.load(f)
    manifest = {"points": n, "columns": columns, "edges": edge_cols,
                "max_neighbors": MAX_NEIGHBORS, "stats": stats,
                "evaluation": evaluation(), "features": feature_insights()}
    mpath = os.path.join(OUT, "manifest.json")
    if os.path.exists(mpath):
        with open(mpath) as f:
            old = json.load(f)
        if "people" in old and old.get("points") == n:
            manifest["people"] = old["people"]
            # Keep the person-shard block written by export_people.py for the same points.
    with open(mpath, "w") as f:
        json.dump(manifest, f, indent=1)
    size = lambda p: os.path.getsize(os.path.join(OUT, p)) / 1e6
    print(f"{n:,} points, {len(indices):,} stored neighbour links "
          f"(from {g.nnz:,}); galaxy.bin {size('galaxy.bin'):.1f} MB, "
          f"edges.bin {size('edges.bin'):.1f} MB")


if __name__ == "__main__":
    main()
