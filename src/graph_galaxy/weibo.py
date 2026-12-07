"""
Weibo influence data (DeepInf preprocessed release) -> compact arrays for training.

Source: the preprocessed archive linked from https://github.com/xptree/DeepInf
(Qiu et al., KDD 2018), built from the AMiner Weibo retweet data (Zhang et al., IJCAI 2013).
Research use only. Nothing under data/ is ever committed.

DeepInf layout, one row per instance (an inactive user at observation time):
    adjacency_matrix.npy   [N, s, s]   ego network, s = 50, no self-loops
    influence_feature.npy  [N, s, 2]   [has_acted, is_ego]
    label.npy              [N]         did the ego act afterwards
    vertex_id.npy          [N, s]      global user id of each row
    vertex_feature.npy     [V, d]      global per-user structural features
    deepwalk.emb_64        text        word2vec format, one global embedding per user

Two things differ from what graph_galaxy.models expects, and prepare() fixes both once:
    1. DeepInf puts the ego in the LAST row. The model reads the ego from row 0.
    2. The arrays can be float64 on disk (15+ GB for Weibo). We write uint8 / int32
       copies chunk by chunk and memory-map those instead.
"""

from __future__ import annotations

import json
import os

import numpy as np

HAND_FEATURES = [
    "ego_degree",              # neighbours of the ego inside the sampled network
    "active_neighbors",        # direct neighbours who already acted
    "active_neighbor_frac",
    "active_total",            # anyone in the ego network who already acted
    "active_total_frac",
    "active_2hop",             # acted, exactly two hops from the ego
    "active_components",       # structural diversity: separate groups among active friends
    "active_subgraph_density", # how tightly the active friends know each other
]


def _find(raw_dir: str, name: str) -> str:
    for root, _, files in os.walk(raw_dir):
        if name in files:
            return os.path.join(root, name)
    raise FileNotFoundError(f"{name} not found under {raw_dir}")


def _components(sub: np.ndarray, nodes: np.ndarray) -> np.ndarray:
    """Connected components among `nodes` in each graph of `sub`, vectorised.

    sub: [B, s, s] bool adjacency, nodes: [B, s] bool. Min-label propagation: every node
    starts with its own index and repeatedly takes the smallest label among itself and its
    neighbours. At the fixed point each component carries one label, so the count of
    distinct labels on `nodes` is the component count.
    """
    B, s, _ = sub.shape
    big = np.int16(s + 1)
    lab = np.where(nodes, np.arange(s, dtype=np.int16)[None, :], big)
    m = sub & nodes[:, None, :] & nodes[:, :, None]
    for _ in range(s):
        nb = np.where(m, lab[:, None, :], big).min(-1)
        new = np.minimum(lab, nb)
        if np.array_equal(new, lab):
            break
        lab = new
    # Count distinct labels per row, ignoring the padding label.
    srt = np.sort(lab, axis=1)
    first = np.ones_like(srt, dtype=bool)
    first[:, 1:] = srt[:, 1:] != srt[:, :-1]
    return (first & (srt < big)).sum(1)


def hand_features(adj: np.ndarray, act: np.ndarray) -> np.ndarray:
    """Handcrafted influence features. Ego must be row 0 and its own action zeroed."""
    A = adj.astype(bool)
    a = act.astype(bool)
    nbr = A[:, 0, :].copy()
    nbr[:, 0] = False
    deg = nbr.sum(1)
    act_nbr = nbr & a
    n_act_nbr = act_nbr.sum(1)
    n_act = a[:, 1:].sum(1)
    two = (A[:, 0, :, None] & A).any(1)              # reachable in two steps
    two &= ~nbr
    two[:, 0] = False
    n_act_2 = (two & a).sum(1)
    comps = _components(A, act_nbr)
    k = n_act_nbr.astype(np.float32)
    edges = (A & act_nbr[:, None, :] & act_nbr[:, :, None]).sum((1, 2)) / 2
    dens = np.where(k > 1, edges / np.maximum(k * (k - 1) / 2, 1), 0.0)
    s = adj.shape[1]
    return np.stack([
        deg, n_act_nbr, n_act_nbr / np.maximum(deg, 1),
        n_act, n_act / (s - 1), n_act_2, comps, dens,
    ], axis=1).astype(np.float32)


def _load_w2v(path: str, n_vertices: int) -> np.ndarray:
    with open(path, encoding="utf-8") as f:
        V, d = map(int, f.readline().split())
        emb = np.zeros((n_vertices, d), dtype=np.float32)
        for line in f:
            parts = line.split()
            if len(parts) == d + 1:
                i = int(parts[0])
                if i < n_vertices:
                    emb[i] = np.asarray(parts[1:], dtype=np.float32)
    return emb


def prepare(raw_dir: str, out_dir: str, chunk: int = 20000) -> dict:
    """Convert the DeepInf Weibo folder into compact arrays under out_dir. Idempotent."""
    meta_path = os.path.join(out_dir, "meta.json")
    if os.path.exists(meta_path):
        with open(meta_path) as f:
            return json.load(f)
    os.makedirs(out_dir, exist_ok=True)

    adj_in = np.load(_find(raw_dir, "adjacency_matrix.npy"), mmap_mode="r")
    inf_in = np.load(_find(raw_dir, "influence_feature.npy"), mmap_mode="r")
    lab_in = np.load(_find(raw_dir, "label.npy"), mmap_mode="r")
    vid_in = np.load(_find(raw_dir, "vertex_id.npy"), mmap_mode="r")
    N, s, _ = adj_in.shape

    # Ego to row 0, everyone else keeps their order.
    perm = np.r_[s - 1, np.arange(s - 1)]

    out = {
        "adj": np.lib.format.open_memmap(os.path.join(out_dir, "adj.npy"), "w+", np.uint8, (N, s, s)),
        "act": np.lib.format.open_memmap(os.path.join(out_dir, "act.npy"), "w+", np.uint8, (N, s)),
        "vid": np.lib.format.open_memmap(os.path.join(out_dir, "vid.npy"), "w+", np.int32, (N, s)),
        "hand": np.lib.format.open_memmap(os.path.join(out_dir, "hand.npy"), "w+", np.float32,
                                          (N, len(HAND_FEATURES))),
    }
    ego_flag_ok = True
    ego_active = 0
    for i in range(0, N, chunk):
        j = min(i + chunk, N)
        a = np.asarray(adj_in[i:j])[:, perm][:, :, perm]
        a = (a != 0).astype(np.uint8)
        np.einsum("bii->bi", a)[:] = 0              # no self-loops; the model adds its own
        f = np.asarray(inf_in[i:j])[:, perm]
        ego_flag_ok &= bool((f[:, 0, 1] == 1).all() and (f[:, 1:, 1] == 0).all())
        act = (f[:, :, 0] != 0).astype(np.uint8)
        ego_active += int(act[:, 0].sum())
        act[:, 0] = 0
        # The ego's own action is the label. It must never be an input, whatever the file says.
        out["adj"][i:j] = a
        out["act"][i:j] = act
        out["vid"][i:j] = np.asarray(vid_in[i:j])[:, perm]
        out["hand"][i:j] = hand_features(a, act)
        print(f"  prepared {j}/{N}", flush=True)
    for m in out.values():
        m.flush()
    np.save(os.path.join(out_dir, "y.npy"), np.asarray(lab_in).astype(np.int8))

    vf = np.load(_find(raw_dir, "vertex_feature.npy")).astype(np.float32)
    np.save(os.path.join(out_dir, "vertex_feature.npy"), vf)
    try:
        emb = _load_w2v(_find(raw_dir, "deepwalk.emb_64"), vf.shape[0])
        np.save(os.path.join(out_dir, "deepwalk64.npy"), emb)
        has_emb = True
    except FileNotFoundError:
        has_emb = False

    y = np.load(os.path.join(out_dir, "y.npy"))
    meta = {
        "n_instances": int(N), "ego_size": int(s), "n_vertices": int(vf.shape[0]),
        "d_vertex_feature": int(vf.shape[1]), "positive_rate": float(y.mean()),
        "ego_flag_in_last_row": ego_flag_ok,
        "ego_marked_active_in_source": ego_active,
        "has_deepwalk": has_emb, "hand_features": HAND_FEATURES,
    }
    with open(meta_path, "w") as f:
        json.dump(meta, f, indent=2)
    return meta


class WeiboData:
    """Memory-mapped view of the prepared arrays plus a fixed random split."""

    def __init__(self, out_dir: str, seed: int = 0, train: float = 0.75, val: float = 0.125,
                 limit: int | None = None):
        with open(os.path.join(out_dir, "meta.json")) as f:
            self.meta = json.load(f)
        load = lambda n: np.load(os.path.join(out_dir, n), mmap_mode="r")
        self.adj, self.act, self.vid, self.hand = (load(n) for n in
                                                   ("adj.npy", "act.npy", "vid.npy", "hand.npy"))
        self.y = np.load(os.path.join(out_dir, "y.npy")).astype(np.float32)
        self.vertex_feature = np.load(os.path.join(out_dir, "vertex_feature.npy"))
        p = os.path.join(out_dir, "deepwalk64.npy")
        self.deepwalk = np.load(p) if os.path.exists(p) else None

        N = len(self.y)
        idx = np.random.default_rng(seed).permutation(N)
        if limit:
            idx = idx[:limit]
            # Same seed, so a --limit run is a strict subset of the full split.
        n_tr, n_va = int(len(idx) * train), int(len(idx) * val)
        self.train_idx = np.sort(idx[:n_tr])
        self.val_idx = np.sort(idx[n_tr:n_tr + n_va])
        self.test_idx = np.sort(idx[n_tr + n_va:])
