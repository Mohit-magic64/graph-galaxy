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

OWN-WORLD: A light, user-supplied system, replacing the app's dark world on this page only (the app keeps its own). White canvas (#ffffff) with soft (#f7f7f7) and strong (#f2f2f2) greys, hairlines #dddddd / #ebebeb / #c1c1c1, ink #222222, body #3f3f3f, muted #6a6a6a. The data is the colour: an 8-hue categorical set validated for white and a single-hue blue sequential ramp (web/site/palette.ts), drawn as ink-on-paper dots on the page's own white. One accent, #ff385c (pressed #e00b41), only on the primary button and the "retweeted" state. Hairline cards at 14px, buttons at 8px, pills for nav links and map captions; one shadow tier, only on what floats over the map. 64px section rhythm.

TYPE: Inter alone, self-hosted, at modest weights (display 700 at up to 2.75rem, chapter titles 600, band titles 700 at 28px), tabular figures throughout. One loud number style, 64px/700, spent on the hero result and the live readout.

STORY: A visitor learns the question (will you retweet when friends do), sees the network's shape, watches one neighbourhood and the model's attention, then sees the 3-seed scoreboard and the stated limits, and leaves for the repo.

FIRST VIEWPORT: Left 40%: headline "When your friends retweet, will you?", one line of setup, GitHub link as the solid accent button and "Read the results" as an outlined secondary button, then the headline result (81%) in a hairline card. Right 60% to the edge: the live galaxy canvas on white, coloured by community; a white caption pill "199,744 Weibo users, placed by a graph neural network". Below the fold hint: the first chapter's number.

FORM: sticky scrollytelling, position 5 on the grounded list; seed:4cadc70779584306.
Signature interaction: chapter scroll drives the canvas between states (community colour -> retweet rate -> zoom into the largest community with the rest dimmed -> model prediction -> the neighbourhood with attention edges, where tapping a friend flips them and the real GAT re-predicts). Motion grammar: one eased camera/colour tween per chapter boundary, nothing else moves; reduced motion swaps instantly.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
