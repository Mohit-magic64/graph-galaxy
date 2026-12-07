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
                "max_neighbors": MAX_NEIGHBORS, "stats": stats}
    with open(os.path.join(OUT, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1)
    size = lambda p: os.path.getsize(os.path.join(OUT, p)) / 1e6
    print(f"{n:,} points, {len(indices):,} stored neighbour links "
          f"(from {g.nnz:,}); galaxy.bin {size('galaxy.bin'):.1f} MB, "
          f"edges.bin {size('edges.bin'):.1f} MB")


if __name__ == "__main__":
    main()
