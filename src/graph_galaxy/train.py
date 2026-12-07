"""
Batching and the training loop, adapted from social-influence-gnn/src/train.py for the
prepared Weibo arrays (graph_galaxy.weibo).
"""

from __future__ import annotations

import copy
import time

import numpy as np
import torch
import torch.nn as nn
from sklearn.metrics import average_precision_score

from .evaluate import compute_metrics, pick_threshold


class WeiboBatcher:
    """Instance indices -> the [B, s, F] tensors graph_galaxy.models expects.

    Node channels: [has_acted, is_ego, global vertex features (standardised),
    optionally the 64-d DeepWalk embedding].
    """

    def __init__(self, data, use_deepwalk: bool = False):
        self.data = data
        vf = data.vertex_feature.astype(np.float32)
        sd = vf.std(0)
        sd[sd < 1e-6] = 1.0
        self.node_table = (vf - vf.mean(0)) / sd
        # Global, label-free statistics (as DeepInf does), so no train/test leak.
        self.struct = data.deepwalk if (use_deepwalk and data.deepwalk is not None) else None
        self.d_node = 2 + self.node_table.shape[1]
        self.d_struct = 0 if self.struct is None else self.struct.shape[1]
        self.y = data.y

    def fit_hand_scaler(self, train_idx):
        h = np.asarray(self.data.hand)
        mu, sd = h[train_idx].mean(0), h[train_idx].std(0)
        sd[sd < 1e-6] = 1.0
        self.hand_scaled = ((h - mu) / sd).astype(np.float32)
        self.d_hand = h.shape[1]
        self.hand_mu, self.hand_sd = mu, sd
        return mu, sd

    def make(self, idx):
        d = self.data
        ids = np.asarray(d.vid[idx])
        act = torch.from_numpy(np.asarray(d.act[idx], dtype=np.float32))
        B, s = act.shape
        mask = torch.ones(B, s)
        is_ego = torch.zeros(B, s)
        is_ego[:, 0] = 1.0
        tab = torch.from_numpy(self.node_table[ids])
        x = torch.cat([act.unsqueeze(-1), is_ego.unsqueeze(-1), tab], dim=-1)
        struct = None if self.struct is None else torch.from_numpy(self.struct[ids])
        adj = torch.from_numpy(np.asarray(d.adj[idx], dtype=np.float32))
        hand = torch.from_numpy(self.hand_scaled[idx])
        y = torch.from_numpy(self.y[idx])
        return x, adj, mask, hand, struct, y


@torch.no_grad()
def predict(model, batcher, idx, batch_size=1024):
    model.eval()
    out = []
    for i in range(0, len(idx), batch_size):
        x, adj, mask, hand, struct, _ = batcher.make(idx[i:i + batch_size])
        out.append(torch.sigmoid(model(x, adj, mask, hand, struct)).numpy())
    return np.concatenate(out)


def train_model(model, batcher, train_idx, val_idx, test_idx, epochs=10, batch_size=512,
                lr=3e-3, weight_decay=5e-4, patience=3, seed=0, log=print):
    """Class-weighted BCE, early stop on validation AUC-PR, score test once."""
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    y_tr = batcher.y[train_idx]
    pos_w = float((len(y_tr) - y_tr.sum()) / max(y_tr.sum(), 1))
    lossf = nn.BCEWithLogitsLoss(pos_weight=torch.tensor(pos_w))
    opt = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=weight_decay)
    sched = torch.optim.lr_scheduler.ReduceLROnPlateau(opt, mode="max", factor=0.5, patience=1)

    best, best_state, bad, history = -1.0, None, 0, []
    for ep in range(epochs):
        t0 = time.time()
        model.train()
        perm = rng.permutation(train_idx)
        tot, nb = 0.0, 0
        for i in range(0, len(perm), batch_size):
            # Sorted indices inside a batch read the memory map sequentially; the batch
            # membership is still random.
            b = np.sort(perm[i:i + batch_size])
            x, adj, mask, hand, struct, y = batcher.make(b)
            loss = lossf(model(x, adj, mask, hand, struct), y)
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            opt.step()
            tot += loss.item()
            nb += 1
        val_ap = average_precision_score(batcher.y[val_idx], predict(model, batcher, val_idx))
        sched.step(val_ap)
        history.append({"epoch": ep + 1, "loss": tot / nb, "val_ap": val_ap,
                        "seconds": time.time() - t0})
        log(f"    ep{ep + 1:>3} loss={tot / nb:.4f} val_ap={val_ap:.4f} ({time.time() - t0:.0f}s)")
        if val_ap > best + 1e-5:
            best, best_state, bad = val_ap, copy.deepcopy(model.state_dict()), 0
        else:
            bad += 1
            if bad >= patience:
                break
    model.load_state_dict(best_state)
    thr = pick_threshold(batcher.y[val_idx], predict(model, batcher, val_idx))
    scores = predict(model, batcher, test_idx)
    return model, compute_metrics(batcher.y[test_idx], scores, thr), history
