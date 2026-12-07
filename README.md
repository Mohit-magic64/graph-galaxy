# graph-galaxy

Explore social influence patterns that a graph neural network learns, from the whole network down to one person.

The plan has three zoom levels:

1. **Galaxy.** Every user is a point, placed by learned similarity and coloured by community or predicted adoption.
2. **Neighbourhood.** The real friendship edges inside a cluster, its hubs and bridges, and cascade playback.
3. **Person.** One ego network. Attention weights show which friends drive the prediction, and a what-if mode lets you toggle friends and see the prediction change live in the browser.

The model and the measurement approach come from [social-influence-gnn](https://github.com/Mohit-magic64/social-influence-gnn).

## Status

| Phase | What | State |
|---|---|---|
| 1 | Weibo loader, GAT and baselines on real data | in progress |
| 2 | Embeddings, UMAP layout, communities, exported files | planned |
| 3 | Galaxy view (WebGL) | planned |
| 4 | Person view with attention | planned |
| 5 | What-if (ONNX in the browser) and cascade playback | planned |
| 6 | Honesty panel, tour, deploy | planned |

## Data

The project uses Weibo from the DeepInf preprocessed release (Qiu et al., KDD 2018), which is built on the AMiner Weibo retweet data (Zhang et al., IJCAI 2013). Download `DeepInf.tar.gz` from the links in the [DeepInf README](https://github.com/xptree/DeepInf). Extract only `weibo/weibo.tar.gz` into `data/raw/weibo/`.

The data is for research use. It is never committed: `data/` is in `.gitignore`.

Weibo has 779,164 instances. Each is a user who was inactive at observation time, with a 50-person ego network. The label is whether the user retweeted afterwards. The dataset covers 1.78M users, and DeepInf balanced the classes to a 25% positive rate.

## Running Phase 1 (CPU only)

```bash
python -m venv .venv && .venv/Scripts/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -e .

python scripts/phase1.py --prepare-only            # one-time conversion, writes data/weibo/
python scripts/phase1.py --limit 100000 --seeds 0  # quick check
python scripts/phase1.py --seeds 0 1 2             # full run
```

`prepare` moves the ego to row 0, strips self-loops, zeroes the ego's own action (it is the label), and writes uint8 arrays. Training then memory-maps them, and the 7.8 GB float32 adjacency becomes about 1.9 GB.

Each run writes `results/phase1_<tag>.md` and `.json`.

## References

- Qiu et al. *DeepInf: Social Influence Prediction with Deep Learning.* KDD 2018.
- Zhang et al. *Social Influence Locality for Modeling Retweeting Behaviors.* IJCAI 2013.
- Veličković et al. *Graph Attention Networks.* ICLR 2018.
- Ugander et al. *Structural diversity in social contagion.* PNAS 2012.
