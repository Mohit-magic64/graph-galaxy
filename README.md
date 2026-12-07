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
| 1 | Weibo loader, GAT and baselines on real data | done (3 seeds) |
| 2 | Embeddings, UMAP layout, communities, exported files | done |
| 3 | Galaxy view (WebGL) | done |
| 4 | Person view with attention | done |
| 5 | What-if (ONNX in the browser) | done; cascade playback dropped, the data has no timestamps |
| 6 | Results panel, tour, deploy prep | done; not deployed |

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

## Results

Full Weibo, test set of 97,396 instances. The numbers are the mean ± sd over 3 seeds, each with its own 75/12.5/12.5 split. Random ranking scores 0.5 AUC-ROC and 0.25 AUC-PR.

| Model | AUC-ROC | AUC-PR | F1 |
|---|---|---|---|
| Active-friend share (no training) | 0.419 ± 0.003 | 0.204 ± 0.002 | 0.399 ± 0.001 |
| Logistic regression, handcrafted | 0.716 ± 0.003 | 0.422 ± 0.005 | 0.493 ± 0.002 |
| Logistic regression + profile features | 0.767 ± 0.002 | 0.505 ± 0.003 | 0.534 ± 0.001 |
| GCN + handcrafted | 0.797 ± 0.001 | 0.545 ± 0.002 | 0.559 ± 0.002 |
| GAT + handcrafted | 0.809 ± 0.002 | 0.568 ± 0.003 | 0.570 ± 0.002 |
| GAT + handcrafted + DeepWalk | **0.828 ± 0.001** | **0.599 ± 0.002** | **0.590 ± 0.001** |

Within each seed, every model is tested on the same split. The AUC-ROC gaps were the same sign in all three seeds:

| Comparison | Seed 0 | Seed 1 | Seed 2 |
|---|---|---|---|
| GAT vs best logistic regression | +0.042 | +0.044 | +0.041 |
| GCN vs best logistic regression | +0.028 | +0.032 | +0.031 |
| GAT vs GCN | +0.015 | +0.012 | +0.011 |
| GAT + DeepWalk vs GAT | +0.018 | +0.018 | +0.019 |

The graph models beat the best non-graph baseline. Attention beats plain neighbour averaging, and DeepWalk structure adds more. Three seeds is enough to show each gap is consistent, not enough for a formal significance test.

On its own, the most predictive signal is how tightly a person's retweeting friends know each other (AUC 0.69). The raw count and share of retweeting friends rank *below* chance in this sample. That is likely shaped by how DeepInf chose its instances, so read it as a property of the dataset, not of Weibo.

The app uses the plain GAT from seed 0, the model the attention view explains. Full tables are in `results/phase1_full.md`.

## Building the app

After Phase 1 has saved a GAT checkpoint, run these in order. Each writes into `web/public/data/`, which is never committed.

```bash
python scripts/phase2.py --ckpt weights/gat_seed0.pt         # layouts, communities, predictions
python scripts/export_web.py                                 # galaxy, links, results panel data
python scripts/export_people.py --ckpt weights/gat_seed0.pt  # person shards (add --sample N, see below)
python scripts/export_model_web.py --ckpt weights/gat_seed0.pt  # model.onnx for what-if

cd web && npm install && npm run dev     # http://localhost:5173
```

Open the app with `?parity` to check that the browser model matches Python. The console reports the worst difference and PASS or FAIL.

## Deploying

`npm run build` writes a static site to `web/dist/`, with relative paths, so it works from any folder or subpath. No server code is needed.

- **Size.** The galaxy files are a few MB. Person shards for all 199k users come to about 1.2 GB. `export_people.py --sample 20000` keeps about a tenth of that. People outside the sample still appear on the map, and their person view explains that they are not included.
- **Data terms.** Every exported file is derived from the DeepInf release, which is for research use. Check its terms before putting per-user data on a public site.

## References

- Qiu et al. *DeepInf: Social Influence Prediction with Deep Learning.* KDD 2018.
- Zhang et al. *Social Influence Locality for Modeling Retweeting Behaviors.* IJCAI 2013.
- Veličković et al. *Graph Attention Networks.* ICLR 2018.
- Ugander et al. *Structural diversity in social contagion.* PNAS 2012.
