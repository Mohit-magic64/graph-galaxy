# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

The existing Vite 8 + React 19 + TypeScript app in `web/`. The project landing page is part of that build, so it shares tooling and deploys with it. Deploy target: GitHub Pages for the repo Mohit-magic64/graph-galaxy, served under a subpath, which is why the build uses `base: './'`.

## Users

Visitors to the project page come in layers, and the page has to serve all of them:

- **Skimmers** (recruiters, hiring managers): need the headline result and what was built, in seconds.
- **Curious non-specialists**: need the idea of social influence on a network explained plainly, with visuals.
- **ML researchers and peers**: will check the method, baselines, seeds and caveats, and need rigor and honesty.

The interactive app (galaxy view, person view, what-if) is the hands-on tool behind the page. It currently runs locally on the full dataset.

## Product Purpose

graph-galaxy shows what a graph neural network learns about social influence, at three zoom levels:

- the whole network: 199,744 Weibo users placed by the GNN's embedding
- a community
- one person's 50-friend neighbourhood, with the model's attention and a live in-browser what-if

The question behind it: when friends retweet something, will this person retweet too?

Success: a visitor understands the question, sees that the graph models really beat strong non-graph baselines, and trusts the result because its limits are stated up front.

## Positioning

The model is explained end to end with real results, not shown as a black box:

- Real full-scale data: DeepInf Weibo, 779,164 instances.
- Three-seed results with per-seed gaps.
- An attention view of individual predictions.
- An exported GAT running in the browser that matches PyTorch to within 1e-6.
- An explicit list of what the data cannot tell you.

## Capabilities and Constraints

- **Data:** DeepInf preprocessed Weibo (Qiu et al., KDD 2018), built on AMiner Weibo (Zhang et al., IJCAI 2013).
  - It is for research use, and its licence terms are unconfirmed.
  - No raw or per-user data may be committed, and none may go on the public page.
  - Aggregate results and plots are fine.
- **Models:** logistic regression baselines, GCN, GAT, and GAT + DeepWalk, all trained on CPU only.
- **Results** (test AUC-ROC, mean ± sd over 3 seeds):

  | Model | AUC-ROC |
  |---|---|
  | Active-friend share | 0.419 ± 0.003 |
  | Logistic regression | 0.716 ± 0.003 |
  | Logistic regression + profile | 0.767 ± 0.002 |
  | GCN | 0.797 ± 0.001 |
  | GAT | 0.809 ± 0.002 |
  | GAT + DeepWalk | 0.828 ± 0.001 |

  Every gap has the same sign in all three seeds.
- **Findings:**
  - Tightness among retweeting friends is the strongest single signal (AUC 0.69).
  - The count and share of retweeting friends rank below chance. This is likely an artifact of how DeepInf sampled its instances.
- **Caveats that must stay visible:**
  - The sample is balanced at 25% positives, so absolute probabilities are inflated.
  - The network is stitched together from 50-person samples.
  - Attention is not cause.
  - Influence cannot be separated from similarity.
  - There are no timestamps, so there is no cascade playback.
- **Live app:** the interactive app is not deployed publicly. The landing page shows it through screenshots and links to the repo.

## Brand Commitments

- Name: **graph-galaxy**, written in lowercase.
- Byline: **Mohit**, with GitHub https://github.com/Mohit-magic64.
- The page and the repository credit only the author.

## Evidence on Hand

- Results: `results/phase1_full.md` and `.json` (3 seeds).
- Plots: `results/phase2_deepwalk_communities.png`, `phase2_gnn_communities.png` and `phase2_gnn_pred.png`.
- Screenshots and recordings of the app: can be captured from the local build.
- Related repo: https://github.com/Mohit-magic64/social-influence-gnn.
- Not available, and must not be invented: users, testimonials, press, citations of this work, or any deployment metrics.

## Product Principles

1. Honesty over hype: every claim on the page has a number behind it, and its limits are stated next to it.
2. Layered depth: the hook in seconds, the mechanism in a minute, full rigor for those who keep reading.
3. Show the network, not stock imagery: the visuals come from the project's own data and models.
4. Small and fast: a static page with no per-user data shipped.
