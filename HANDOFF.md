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

1. **Put the landing page live.** Follow [Making the page live](#making-the-page-live) below. Not yet done.
2. **Check the live page** at desktop and phone sizes. The model (onnxruntime-web, about 15 MB of wasm) should load, and the neighbourhood readout should change when a friend is tapped.
3. **Confirm two names in the design records.** The north star "The Paper Atlas" in `DESIGN.md` was proposed, not chosen. The THESIS in `.impeccable/surfaces/web-site-index-html.md` still says the page refuses hero-plus-feature-cards, while results, limits and steps now sit in cards.
4. **Optional:** deploy the full explorer (`web/src`). It needs the per-user exports and a decision on the data terms (see below). `export_people.py --sample 20000` keeps the person shards near 120 MB instead of 1.2 GB.

## Making the page live

The site is built and published by `.github/workflows/pages.yml`. GitHub only runs the publish step once Pages is switched on, so this is done once, by hand, by the repo owner.

### Part 1: switch Pages on

1. Open https://github.com/Mohit-magic64/graph-galaxy and click **Settings** (the tab with a gear, top right of the repo).
2. In the left sidebar, under **Code and automation**, click **Pages**.
3. Under **Build and deployment**, open the **Source** dropdown and choose **GitHub Actions**. It saves straight away; there is no Save button.

Do not pick "Deploy from a branch", and do not accept a suggested workflow such as "Static HTML" or "Jekyll". The repo already has its own workflow.

### Part 2: after selecting GitHub Actions

4. **Start the first deploy.** The push that added the workflow ran before Pages was on, so its run either failed or never published. Click the **Actions** tab, choose **Landing page** in the left list, then click **Run workflow** on the right, keep the branch on `main`, and click the green **Run workflow** button.
5. **Wait for it to finish** (about 2–4 minutes). Refresh the page, open the new run, and wait for both jobs to turn green: **build** (installs packages and runs `npm run build:site`), then **deploy**.
6. **Open the site.** When **deploy** finishes, its box shows the link. It is also at the top of **Settings → Pages** ("Your site is live at …"):
   https://mohit-magic64.github.io/graph-galaxy/
   A 404 in the first minute is normal; wait and reload.
7. **Check it works:**
   - The map of dots appears beside the headline, and the 81% stat card shows a number, not a blank.
   - Scrolling recolours the map, then switches to the neighbourhood of 50 people.
   - In "Your turn", tapping a friend changes the percentage. The first prediction can take a few seconds while the model downloads.
   - On a phone, the map sits behind the text and the buttons fill the width.
   - The browser console (F12 → Console) shows no red errors.
8. **Optional: link it from the repo.** On the repo's main page, click the gear next to **About**, tick **Use your GitHub Pages website**, and save. The address then shows at the top of the repo.

From then on, every push to `main` that changes anything under `web/` redeploys the page by itself. Re-run the workflow by hand (step 4) only to redeploy without a change.

### If something goes wrong

| What you see | What to do |
|---|---|
| **deploy** fails with "Branch "main" is not allowed to deploy to github-pages" | Settings → Environments → **github-pages** → Deployment branches and tags: allow `main` (or pick "No restriction"), then re-run the workflow. |
| **deploy** fails with "Get Pages site failed" or "Not Found" | Pages is not on yet. Do Part 1 again, check the Source says GitHub Actions, then re-run. |
| **build** fails at `npm ci` | `web/package-lock.json` is out of step with `web/package.json`. Run `npm install` in `web/` locally, commit the lock file, and push. |
| **build** fails at `tsc` | A type error. Run `npm run build:site` in `web/` locally, fix it, and push. |
| The page loads but is blank or unstyled | Open the console. A 404 on `./data/galaxy.json` means `web/site/public/data/` is missing from the commit; run `python scripts/export_site.py` and commit its output. |
| The map shows but the percentage stays at "…" or "—" | The model failed to load, usually on a very old browser or a blocked wasm download. Try another browser; the rest of the page still works. |
| Run workflow is missing | You are not on the **Landing page** workflow, or you lack write access to the repo. |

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
