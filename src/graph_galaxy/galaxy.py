"""
Phase 2: turn the prepared Weibo arrays (and, if present, a trained GAT) into the
files the galaxy viewer draws.

Every step caches its output under data/galaxy/, so reruns only redo what changed.

Steps
    user_graph   stitch the 779k ego networks into one user graph (CSR)
    communities  Leiden on that graph
    ego_table    one row per unique ego user: activity, label rate, degree, community
    gnn_pass     (needs a checkpoint) per-instance predictions and ego embeddings,
                 averaged per user
    layout       UMAP to 2D, from GNN embeddings if available, else DeepWalk
    export       points.parquet, edges.parquet, communities.json, preview.png
"""

from __future__ import annotations

import json
import os
import time

import numpy as np
import scipy.sparse as sp

from .weibo import HAND_FEATURES

KEY = 2_000_000  # > number of users, used to pack (u, v) pairs into one int64


def _log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def user_graph(prep: str, out: str, chunk: int = 50_000) -> sp.csr_matrix:
    path = os.path.join(out, "user_graph.npz")
    if os.path.exists(path):
        return sp.load_npz(path)
    adj = np.load(os.path.join(prep, "adj.npy"), mmap_mode="r")
    vid = np.load(os.path.join(prep, "vid.npy"), mmap_mode="r")
    keys = []
    for i in range(0, len(vid), chunk):
        a = np.triu(np.asarray(adj[i:i + chunk]), 1)
        v = np.asarray(vid[i:i + chunk]).astype(np.int64)
        b, r, c = np.nonzero(a)
        u, w = v[b, r], v[b, c]
        keys.append(np.unique(np.minimum(u, w) * KEY + np.maximum(u, w)))
    k = np.unique(np.concatenate(keys))
    u, w = k // KEY, k % KEY
    n = int(max(u.max(), w.max())) + 1
    g = sp.coo_matrix((np.ones(len(k), np.float32), (u, w)), shape=(n, n)).tocsr()
    g = (g + g.T).tocsr()
    sp.save_npz(path, g)
    _log(f"user graph: {n:,} ids, {len(k):,} edges")
    return g


def communities(g: sp.csr_matrix, out: str, seed: int = 0) -> np.ndarray:
    path = os.path.join(out, "community.npy")
    if os.path.exists(path):
        return np.load(path)
    import igraph as ig
    import leidenalg
    coo = sp.triu(g, 1).tocoo()
    el = os.path.join(out, "edges.txt")
    # igraph reads an edge list in C. Building it from a Python list of 45M pairs costs ~5 GB.
    np.savetxt(el, np.c_[coo.row, coo.col], fmt="%d")
    graph = ig.Graph.Read_Edgelist(el, directed=False)
    os.remove(el)
    if graph.vcount() < g.shape[0]:
        graph.add_vertices(g.shape[0] - graph.vcount())
    part = leidenalg.find_partition(graph, leidenalg.ModularityVertexPartition, seed=seed,
                                    n_iterations=2)
    memb = np.asarray(part.membership, dtype=np.int32)
    np.save(path, memb)
    _log(f"Leiden: {len(set(memb.tolist())):,} communities, modularity {part.modularity:.3f}")
    return memb


def ego_table(prep: str, g: sp.csr_matrix, comm: np.ndarray) -> dict:
    vid = np.load(os.path.join(prep, "vid.npy"), mmap_mode="r")
    hand = np.load(os.path.join(prep, "hand.npy"), mmap_mode="r")
    y = np.load(os.path.join(prep, "y.npy")).astype(np.float32)
    egos = np.asarray(vid[:, 0]).astype(np.int64)
    users, inv, counts = np.unique(egos, return_inverse=True, return_counts=True)
    k = HAND_FEATURES.index("active_neighbor_frac")
    per = lambda x: np.bincount(inv, weights=x, minlength=len(users)) / counts
    return {
        "user": users, "inv": inv, "n_instances": counts,
        "label_rate": per(y),
        "active_frac": per(np.asarray(hand[:, k], dtype=np.float64)),
        "degree": np.diff(g.indptr)[users],
        "community": comm[users],
    }


def gnn_pass(prep: str, ckpt_path: str, out: str, batch: int = 2048) -> dict | None:
    """Per-instance probability and ego embedding from the trained GAT."""
    pp, pe = os.path.join(out, "inst_prob.npy"), os.path.join(out, "inst_emb.npy")
    if os.path.exists(pp) and os.path.exists(pe):
        return {"prob": np.load(pp), "emb": np.load(pe, mmap_mode="r")}
    if not ckpt_path or not os.path.exists(ckpt_path):
        return None
    import torch

    from .models import InfluenceModel
    from .train import WeiboBatcher
    from .weibo import WeiboData

    ck = torch.load(ckpt_path, weights_only=False)
    model = InfluenceModel(**ck["config"])
    model.load_state_dict(ck["state_dict"])
    model.eval()
    d = WeiboData(prep)
    b = WeiboBatcher(d, use_deepwalk=ck["config"]["use_struct_emb"])
    mu, sd = np.asarray(ck["hand_mean"]), np.asarray(ck["hand_std"])
    b.hand_scaled = ((np.asarray(d.hand) - mu) / sd).astype(np.float32)
    # The training-split scaler from the checkpoint, not a fresh fit.
    N = len(d.y)
    prob = np.zeros(N, np.float32)
    emb = np.lib.format.open_memmap(pe, "w+", np.float16, (N, ck["config"]["hidden"]))
    with torch.no_grad():
        for i in range(0, N, batch):
            idx = np.arange(i, min(i + batch, N))
            x, adj, mask, hand, struct, _ = b.make(idx)
            logit, h = model(x, adj, mask, hand, struct, return_emb=True)
            prob[idx] = torch.sigmoid(logit).numpy()
            emb[idx] = h.numpy().astype(np.float16)
            if (i // batch) % 50 == 0:
                _log(f"  gnn pass {min(i + batch, N):,}/{N:,}")
    emb.flush()
    np.save(pp, prob)
    return {"prob": prob, "emb": emb}


def per_user_mean(inv: np.ndarray, n_users: int, x: np.ndarray, chunk: int = 100_000):
    out = np.zeros((n_users, x.shape[1]), np.float64)
    for i in range(0, len(inv), chunk):
        np.add.at(out, inv[i:i + chunk], np.asarray(x[i:i + chunk], dtype=np.float64))
    return (out / np.bincount(inv, minlength=n_users)[:, None]).astype(np.float32)


def layout(feat: np.ndarray, out: str, name: str, seed: int = 0) -> np.ndarray:
    path = os.path.join(out, f"xy_{name}.npy")
    if os.path.exists(path):
        xy = np.load(path)
        if xy.shape == (feat.shape[0], 2):
            return xy
        # A stale or broken cache (wrong shape) is recomputed rather than trusted.
    import umap
    _log(f"UMAP on {feat.shape[0]:,} x {feat.shape[1]} ({name})")
    # Seeded, so single-threaded by design; pinned to the current layout pipeline so the
    # picture does not silently change with a umap upgrade.
    reducer = umap.UMAP(n_neighbors=15, min_dist=0.05, metric="cosine", random_state=seed,
                        low_memory=True, n_jobs=1, compatibility_layout=True)
    xy = np.asarray(reducer.fit_transform(feat), dtype=np.float32)
    if xy.shape != (feat.shape[0], 2):
        raise RuntimeError(f"UMAP returned shape {xy.shape}, expected ({feat.shape[0]}, 2)")
    np.save(path, xy)
    return xy


def ego_edges(g: sp.csr_matrix, users: np.ndarray) -> np.ndarray:
    """Friendships between ego users, as row indices into the points table."""
    sub = sp.triu(g[users][:, users], 1).tocoo()
    return np.c_[sub.row, sub.col].astype(np.int32)
