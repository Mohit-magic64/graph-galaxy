---
version: 1
slug: "web-site-index-html"
primary_target: "web/site/index.html"
related_targets: []
---

# Surface: project landing page (web/site/)

Mode: Persuade. Public GitHub Pages page for graph-galaxy, built with the existing Vite app as a second entry (web/site/). Serves layered visitors: skimmers get the headline in seconds, non-specialists the idea, researchers the method, seeds and limits.

Primary action: "View the code on GitHub" (the repo). Secondary: read the results.

Constraints: no per-user data ships. The galaxy is drawn from aggregated density cells of the real GNN layout (cells with fewer than 5 users dropped). The attention chapter runs the real GAT (ONNX) on a synthetic neighbourhood, labelled synthetic. The model.json reference cases are not shipped.

## Direction contract

THESIS: The galaxy is the argument. One pinned field of 199,744 people stays on screen while short chapters scroll past and re-colour, zoom and isolate it; the page refuses the hero-plus-feature-cards template and the paper-abstract wall of text.

OWN-WORLD: The app's world, carried to full scale. Near-black space (#05060a) as the whole ground, the twelve-hue community palette as the only saturated colour, glowing additive points, cool off-white type: display in self-hosted Archivo 800 set large and tight (the app never shipped a display face, the craft floor bans a system display face, and Inter-as-display is a known default), body in Inter, the app's own face, and measurements in JetBrains Mono with tabular figures, hairline axes in faint blue-grey, the app's blue (#7aa2ff) reserved for interactive marks and the primary link.

STORY: A visitor learns the question (will you retweet when friends do), sees the network's shape, watches one neighbourhood and the model's attention, then sees the 3-seed scoreboard and the stated limits, and leaves for the repo.

FIRST VIEWPORT: Left 40%: kicker "graph-galaxy", headline "When your friends retweet, will you?", one line of setup, GitHub link as a solid blue button and a "Read the results" text link. Right 60% to the edge: the live galaxy canvas, coloured by community, slowly drifting; a small mono caption "199,744 Weibo users, placed by a graph neural network". Below the fold hint: the first chapter's number.

FORM: sticky scrollytelling, position 5 on the grounded list; seed:4cadc70779584306.
Signature interaction: chapter scroll drives the canvas between states (community colour -> retweet rate -> zoom into the largest community with the rest dimmed -> model prediction -> the neighbourhood with attention edges, where tapping a friend flips them and the real GAT re-predicts). Motion grammar: one eased camera/colour tween per chapter boundary, nothing else moves except the slow drift; reduced motion swaps instantly.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
