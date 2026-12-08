# Handoff

Where graph-galaxy stands, what is left, and what to keep in mind before changing it. As of 2026-12-08, `main` at the commit that adds this file.

## In one paragraph

A GAT trained on DeepInf's Weibo data (779,164 retweet decisions) predicts whether a user retweets once some friends have. It beats every model that ignores the network, by a margin that held in all three seeds. There are two front ends: a local deck.gl explorer (`web/src`) that needs the exported data, and a public landing page (`web/site`) that ships only aggregated data and runs the real model in the browser.

## Results (test AUC-ROC, 3 seeds, mean ± sd)

| Model | AUC-ROC |
|---|---|
| Share of friends who retweeted (heuristic) | 0.419 ± 0.003 |
| Logistic regression | 0.716 ± 0.003 |
| Logistic regression + profile features | 0.767 ± 0.002 |
| GCN | 0.797 ± 0.001 |
| GAT | 0.809 ± 0.002 |
| GAT + DeepWalk | 0.828 ± 0.001 |

Every pairwise gap had the same sign in all three seeds. Source: `results/phase1_full.json` and `.md`, merged by `scripts/merge_seeds.py`.

## What is done

| Part | State |
|---|---|
| Phases 1–6 (training, layout, galaxy, person view, what-if, results panel) | done; see the README status table |
| Browser model | ONNX matches PyTorch: 5.96e-8 in Python, 5.06e-7 in the browser (`?parity`) |
| Landing page (`web/site`) | built, reviewed and pushed |
| Pages workflow (`.github/workflows/pages.yml`) | pushed; builds `web/dist-site` on pushes to `main` that touch `web/**` |
| Design records | `PRODUCT.md`, `DESIGN.md`, `.impeccable/` |

## What is left

1. **Turn on GitHub Pages.** Repo Settings → Pages → Source: GitHub Actions, then run the "Landing page" workflow from the Actions tab. The page goes to https://mohit-magic64.github.io/graph-galaxy/. Not yet checked at that address.
2. **Check the live page** at desktop and phone sizes. The model (onnxruntime-web, about 15 MB of wasm) should load, and the neighbourhood readout should change when a friend is tapped.
3. **Confirm two names in the design records.** The north star "The Paper Atlas" in `DESIGN.md` was proposed, not chosen. The THESIS in `.impeccable/surfaces/web-site-index-html.md` still says the page refuses hero-plus-feature-cards, while results, limits and steps now sit in cards.
4. **Optional:** deploy the full explorer (`web/src`). It needs the per-user exports and a decision on the data terms (see below). `export_people.py --sample 20000` keeps the person shards near 120 MB instead of 1.2 GB.

## Running things

Python setup and training: README, "Running Phase 1". App data and the explorer: README, "Building the app".

Landing page:

```bash
python scripts/export_site.py   # writes web/site/public/data/ from data/galaxy/points.parquet and the ONNX model
cd web
npm run dev:site                # http://localhost:5242
npm run build:site              # static site in web/dist-site/
```

`export_site.py` needs Phase 2's `data/galaxy/points.parquet`, `results/phase1_full.json` and the exported `model.onnx`. Its outputs (about 265 kB) are committed, so the page builds in CI without the dataset.

## Landing page layout

| File | Role |
|---|---|
| `web/site/index.html` | Copy and structure. Numbers in the copy are filled from data via `data-fill`, never typed twice. |
| `web/site/main.ts` | Loads data, fills numbers, draws charts, and switches the map state as chapters cross the middle of the viewport. |
| `web/site/galaxy.ts` | Canvas map: dots scattered inside published density cells, drawn as ink on white. Modes: community, retweet, isolate, pred. |
| `web/site/hood.ts` | Synthetic 50-person neighbourhood scored by the real GAT (`web/src/whatif.ts`). Friends are tappable and keyboard-focusable. |
| `web/site/charts.ts` | Results dot plot, table view, feature bars. |
| `web/site/palette.ts` | Page colours for a white surface (validated categorical set, single-hue blue ramp). |
| `web/site/site.css` | Light theme: Inter only, one accent `#ff385c`, 8px buttons, 14px cards, one shadow tier. |
| `web/vite.site.config.ts` | Second Vite entry; `base './'`, output `web/dist-site`. |

## Rules to keep

- **Data is research-only.** Never commit raw or per-user data, model weights (`*.pt`), logs or `web/public/data`. `.gitignore` enforces this; `web/site/public/data/` is the one deliberate exception.
- **The public page ships no per-user data.** The map is drawn from a 112×112 grid with at least 5 users per cell; dot positions inside a cell are random; the neighbourhood is synthetic, with zero node features. 197,368 of 199,744 users are shown, and the rest fall in cells too small to publish. Keep these thresholds if you change `export_site.py`.
- **The rates are inflated.** DeepInf balanced the data to 25% positive. Present rankings, not absolute probabilities, as findings.
- **Credit.** Commits, the page and the repo credit only the author.

## Known limits

- The network is stitched from sampled 50-person ego networks, not Weibo's full graph.
- There are no timestamps, so cascade playback was dropped.
- Attention shows where the model looked, not causation; influence and homophily are not separated.
- The reversed "more active friends, less likely" single-feature effect likely comes from how DeepInf sampled its instances.
