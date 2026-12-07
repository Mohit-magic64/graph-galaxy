"""
Combine Phase 1 runs made in separate invocations (e.g. seed 0, then seeds 1 and 2)
into one results file with mean ± sd across all seeds.

    python scripts/merge_seeds.py results/phase1_full.json results/partial/seeds12/phase1_full.json

Writes results/phase1_full.json and .md (the inputs are read first, so the first may be
the output). Every input must cover the same models and dataset size, and no seed twice.
"""

from __future__ import annotations

import argparse
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from graph_galaxy.evaluate import aggregate, fmt_row  # noqa: E402
from phase1 import MODELS  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inputs", nargs="+")
    ap.add_argument("--out", default=os.path.join(ROOT, "results"))
    args = ap.parse_args()

    parts = []
    for p in args.inputs:
        with open(p) as f:
            parts.append(json.load(f))
    first = parts[0]
    models = first["args"]["models"]
    limit = first["args"]["limit"]
    seeds: list[int] = []
    runs = {k: [] for k in models}
    for r in parts:
        if r["args"]["models"] != models or r["args"]["limit"] != limit:
            sys.exit("inputs differ in models or --limit; refusing to merge")
        if set(r["args"]["seeds"]) & set(seeds):
            sys.exit(f"seed repeated across inputs: {r['args']['seeds']}")
        seeds += r["args"]["seeds"]
        for k in models:
            runs[k] += r["runs"][k]

    meta = first["meta"]
    tag = f"limit{limit}" if limit else "full"
    res = {"meta": meta, "args": {**first["args"], "seeds": seeds, "save": None,
                                  "merged_from": [os.path.relpath(p, ROOT) for p in args.inputs]},
           "runs": runs, "aggregate": {k: aggregate(v) for k, v in runs.items()}}
    os.makedirs(args.out, exist_ok=True)
    with open(os.path.join(args.out, f"phase1_{tag}.json"), "w") as f:
        json.dump(res, f, indent=2)

    n = limit or meta["n_instances"]
    lines = [f"# Phase 1 results: Weibo ({tag})", "",
             f"{n:,} instances, ego size {meta['ego_size']}, positive rate "
             f"{meta['positive_rate']:.3f}, seeds {seeds}, split 75/12.5/12.5, "
             f"threshold picked on validation. Mean ± sd across seeds.", "",
             "| Model | AUC-ROC | AUC-PR | F1 | Precision | Recall |",
             "|---|---|---|---|---|---|"]
    lines += [fmt_row(MODELS[k][0], res["aggregate"][k]) for k in models]
    with open(os.path.join(args.out, f"phase1_{tag}.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
