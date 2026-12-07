"""
Phase 5: export the trained GAT for in-browser what-if inference.

    python scripts/export_model_web.py --ckpt weights/gat_seed0.pt

Writes to web/public/data/ (derived from weights and data, never committed):
    model.onnx       x_node [B,50,F], adj [B,50,50], hand [B,H] (scaled)
                     -> prob [B], attention [B,50], rollout [B,50]
    model.json       hand-feature names and scaler, node channel order, and
                     reference cases (raw inputs + Python outputs) for a parity check
"""

from __future__ import annotations

import argparse
import json
import os
import sys

import numpy as np
import torch

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))

from graph_galaxy.models import InfluenceModel  # noqa: E402
from graph_galaxy.train import WeiboBatcher  # noqa: E402
from graph_galaxy.weibo import HAND_FEATURES, WeiboData  # noqa: E402

DATA = os.environ.get("GG_DATA", os.path.join(ROOT, "data"))
PREP = os.path.join(DATA, "weibo")
OUT = os.environ.get("GG_WEB_DATA", os.path.join(ROOT, "web", "public", "data"))


class WebModel(torch.nn.Module):
    """Fixed-mask wrapper: every Weibo ego network has 50 real nodes."""

    def __init__(self, m: InfluenceModel):
        super().__init__()
        self.m = m

    def forward(self, x_node, adj, hand):
        mask = torch.ones_like(x_node[:, :, 0])
        logit, _, (a1, a2) = self.m(x_node, adj, mask, hand, None, return_attn=True)
        eye = torch.eye(adj.shape[1], dtype=adj.dtype).unsqueeze(0)
        roll = ((0.5 * a2 + 0.5 * eye)[:, 0:1, :] @ a1)[:, 0, :]
        return torch.sigmoid(logit), a2[:, 0, :], roll


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--cases", type=int, default=6)
    args = ap.parse_args()

    ck = torch.load(args.ckpt, weights_only=False)
    cfg = ck["config"]
    assert cfg["encoder"] == "gat" and not cfg["use_struct_emb"], "export the plain GAT"
    m = InfluenceModel(**cfg)
    m.load_state_dict(ck["state_dict"])
    m.eval()
    web = WebModel(m).eval()

    d = WeiboData(PREP)
    b = WeiboBatcher(d)
    mu, sd = np.asarray(ck["hand_mean"]), np.asarray(ck["hand_std"])
    b.hand_scaled = ((np.asarray(d.hand) - mu) / sd).astype(np.float32)

    idx = np.arange(args.cases)
    x, adj, mask, hand, _, _ = b.make(idx)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "model.onnx")
    torch.onnx.export(
        web, (x, adj, hand), path,
        input_names=["x_node", "adj", "hand"], output_names=["prob", "attention", "rollout"],
        dynamic_axes={"x_node": {0: "B"}, "adj": {0: "B"}, "hand": {0: "B"},
                      "prob": {0: "B"}, "attention": {0: "B"}, "rollout": {0: "B"}},
        opset_version=17, dynamo=False,
    )
    # The classic exporter: a small static graph that onnxruntime-web runs as-is.

    with torch.no_grad():
        prob, att, roll = web(x, adj, hand)
    import onnxruntime as ort
    sess = ort.InferenceSession(path)
    o = sess.run(None, {"x_node": x.numpy(), "adj": adj.numpy(), "hand": hand.numpy()})
    err = max(float(np.abs(o[0] - prob.numpy()).max()), float(np.abs(o[1] - att.numpy()).max()))
    print(f"ONNX vs torch max abs diff: {err:.2e}")
    assert err < 1e-4

    cases = []
    for k in range(len(idx)):
        cases.append({
            "adj": adj[k].numpy().astype(np.uint8).ravel().tolist(),
            "act": x[k, :, 0].numpy().astype(np.uint8).tolist(),
            "node_features": x[k, :, 2:].numpy().round(6).tolist(),
            "hand_raw": np.asarray(d.hand[idx[k]]).round(6).tolist(),
            "prob": float(prob[k]), "attention": att[k].numpy().round(6).tolist(),
        })
    meta = {
        "inputs": {"x_node": f"[B, 50, {x.shape[2]}]: [has_acted, is_ego, standardised vertex features]",
                   "adj": "[B, 50, 50] 0/1, no self-loops", "hand": f"[B, {hand.shape[1]}] scaled"},
        "d_node": int(x.shape[2]), "hand_features": HAND_FEATURES,
        "hand_mean": mu.tolist(), "hand_std": sd.tolist(),
        "test_metrics": ck.get("test_metrics"), "cases": cases,
    }
    with open(os.path.join(OUT, "model.json"), "w") as f:
        json.dump(meta, f)
    print(f"wrote {path} ({os.path.getsize(path) / 1e3:.0f} kB) and model.json")


if __name__ == "__main__":
    main()
