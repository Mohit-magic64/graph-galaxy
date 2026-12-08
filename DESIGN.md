---
name: graph-galaxy
description: What a graph neural network learns about social influence, shown on its own map of 199,744 Weibo users.
colors:
  space: "#05060a"
  ink: "#eceef8"
  muted: "#a3a8c3"
  faint: "#868ca8"
  hair: "rgba(163, 168, 195, 0.16)"
  signal-blue: "#7aa2ff"
  signal-blue-hover: "#93b4ff"
  retweet-amber: "#ffc43d"
  above-blue: "#338ced"
  below-red: "#eb6263"
  node-friend: "#4a5070"
  node-distant: "#2c3148"
  community-1: "#ff6384"
  community-2: "#36c5f0"
  community-3: "#ffc43d"
  community-4: "#78dc8c"
  community-5: "#b482ff"
  community-6: "#ff8c46"
  community-7: "#50e6d2"
  community-8: "#f06edc"
  community-9: "#aad25a"
  community-10: "#6e96ff"
  community-11: "#ffaaaa"
  community-12: "#c8c878"
  community-other: "#5a6482"
typography:
  display:
    fontFamily: "Archivo, Inter, system-ui, sans-serif"
    fontSize: "clamp(2.7rem, 5.4vw, 5.6rem)"
    fontWeight: 800
    lineHeight: 0.98
    letterSpacing: "-0.038em"
  headline:
    fontFamily: "Archivo, Inter, system-ui, sans-serif"
    fontSize: "clamp(2.1rem, 4.2vw, 4rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Archivo, Inter, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 2.6vw, 2.5rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.028em"
  numeral:
    fontFamily: "Archivo, Inter, system-ui, sans-serif"
    fontSize: "clamp(3rem, 5vw, 4.6rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.04em"
    fontFeature: "tnum"
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  focus: "4px"
  skip: "8px"
  button: "10px"
  dot: "50%"
spacing:
  gutter: "clamp(20px, 4vw, 56px)"
  actions-gap: "22px"
  hero-gap: "26px"
  chapter-gap: "16px"
  band-head-gap: "52px"
  band-top: "clamp(90px, 13vh, 150px)"
  band-bottom: "clamp(60px, 9vh, 100px)"
components:
  button-primary:
    backgroundColor: "{colors.signal-blue}"
    textColor: "{colors.space}"
    rounded: "{rounded.button}"
    padding: "13px 20px"
  button-primary-hover:
    backgroundColor: "{colors.signal-blue-hover}"
    textColor: "{colors.space}"
  button-primary-big:
    backgroundColor: "{colors.signal-blue}"
    textColor: "{colors.space}"
    rounded: "{rounded.button}"
    padding: "16px 26px"
  text-link:
    textColor: "{colors.ink}"
    padding: "0"
  nav-link:
    textColor: "{colors.muted}"
  sky-caption:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
  readout-value:
    textColor: "{colors.ink}"
    typography: "{typography.numeral}"
---

# Design System: graph-galaxy

## Overview

**Creative North Star: "The Pinned Sky"**

graph-galaxy is drawn on near-black space, and the data is the only thing that glows. One field of points, coloured by the twelve community hues and added together as light, stays pinned beside the reading column while the words scroll past and change what it shows. Everything else on the page is quiet: cool off-white type, blue-grey hairlines, one blue reserved for what you can press. The interactive app in `web/src/` and the public page in `web/site/` share this world; the page carries it to full scale with a display face the app never had.

Density is low and the measure is narrow. Story text sits in a column about 31em wide with generous vertical air between chapters; full-width bands for results, findings, limits and the build follow the sky with the same ground and a single hairline above them. Numbers are set either very large in the display face (a headline result, a live prediction) or small in mono (captions, axes, table cells), never in between.

Motion is one gesture per change of state: an eased camera and colour tween when a chapter boundary is crossed, plus a slow 60-second drift of the whole sky. Nothing else animates. Reduced motion swaps states instantly and stops the drift.

**Key Characteristics:**
- Near-black ground (#05060a) everywhere, including the canvas fill, so the sky has no edge.
- Saturated colour belongs to data only: community hues, the retweet amber, the diverging blue/red.
- Additive, glowing points: overlaps sum to light and dense cores bloom instead of clipping.
- Archivo 800 display, tight and large; Inter body; JetBrains Mono for every measurement.
- One interactive blue (#7aa2ff) for buttons, links, focus rings and attention edges.
- Hairline structure, no cards, no panels on the page.

## Colors

A dark field of cool neutrals, lit only by data hues and a single interface blue.

### Primary
- **Signal Blue** (signal-blue): the only interface colour. The solid GitHub button, link underlines (at 60% alpha), focus rings, text selection (35% alpha), the ego node's attention edges, scoreboard seed dots, and the pipeline markers. Hover lifts it to **Signal Blue, Lit** (signal-blue-hover).

### Secondary
- **Retweet Amber** (retweet-amber): one state, "this person retweeted". Active friends in the neighbourhood and their legend swatch. It shares its value with community hue 3 by design of the app palette.
- **Above Blue** (above-blue) and **Below Red** (below-red): the diverging pair. Feature bars that raise or lower the odds, and the up/down delta beside the live prediction. Never used outside a signed comparison.

### Tertiary
- **The Community Twelve** (community-1 to community-12): twelve hues picked to stay distinct on near-black, from `COMMUNITY_PALETTE` in `web/src/colors.ts`. They colour points by community and appear in miniature in the wordmark. Communities past twelve fall to **Other Slate** (community-other) at lower alpha.
- **Magma Ramp** (defined in `web/src/colors.ts`, dark violet `rgb(40,20,80)` through magenta and amber to pale yellow `rgb(250,240,160)`): every continuous measure (retweet rate, model prediction, active friends, degree). It is a sequential ramp, not a set of tokens; sample it, never pick single stops from it as accents.

### Neutral
- **Deep Space** (space): the ground of every surface, the canvas fill, the text on the blue button, and the paint-order halo behind SVG labels.
- **Cool Ink** (ink): headings, emphasised numbers, active labels.
- **Muted Ink** (muted): body copy in chapters and bands, nav links, captions.
- **Faint Ink** (faint): notes, fine print, axis labels, table headers, footer. The page raises this from the app's `#6c7190` for legibility on long text.
- **Hairline** (hair): every rule and divider: band tops, readout and stat rules, table rows, chart axes, the pipeline track.
- **Friend Slate** (node-friend) and **Distant Slate** (node-distant): inactive friends and friends-of-friends in the neighbourhood graph.

### Named Rules
**The Data Owns The Colour Rule.** Saturated hues appear only where they encode data. Interface chrome is neutral, with Signal Blue the single exception.

**The One Blue Rule.** Signal Blue marks what can be pressed or what the model attends to. Do not use it for decoration, headings, or background fills larger than a button.

**The Same Ground Rule.** Canvas, bands, close and footer all paint Deep Space exactly. Layering is by hairline, never by a second background tone.

## Typography

**Display Font:** Archivo, self-hosted variable woff2 (with Inter, system-ui)
**Body Font:** Inter, self-hosted variable woff2 (with system-ui)
**Label/Mono Font:** JetBrains Mono, self-hosted (with ui-monospace)

**Character:** A heavy, tightly tracked grotesque for claims and numbers, over the app's own quiet Inter, with a mono for anything measured.

### Hierarchy
- **Display** (Archivo 800, clamp 2.7 to 5.6rem, 0.98): the hero question only, capped at 11ch and balanced.
- **Headline** (Archivo 800, clamp 2.1 to 4rem, 1.0): band titles. The closing call scales further (clamp 2.6 to 6rem, 0.96, 12ch).
- **Title** (Archivo 700, clamp 1.75 to 2.5rem, 1.08): chapter headings in the scrolling story. Limit terms use Archivo 700 at 1.3rem.
- **Numeral** (Archivo 800, clamp 3 to 4.6rem, tabular): the live prediction and the three result gaps (clamp 2.4 to 3.6rem). Big numbers are display type, not body.
- **Body** (Inter 400, 17px root / 16px under 900px, 1.6): chapter and band prose in Muted Ink, lede at 1.12rem, notes at 0.9rem in Faint Ink. Measure 31 to 38em.
- **Label** (JetBrains Mono 400 to 500, 11 to 14px, tabular): sky caption, chart axes and values, table cells, deltas, ranges. Scoreboard group labels add uppercase with 0.04em tracking.

### Named Rules
**The Measured In Mono Rule.** A number that is a measurement (AUC, percentage in a caption, axis tick, table cell) is set in JetBrains Mono with tabular figures. A number that is the point of a section is set in Archivo 800.

**The Tight Display Rule.** Archivo is always tracked negative (-0.015em to -0.04em) and set with `text-wrap: balance`. Body text uses `text-wrap: pretty`.

## Layout

On wide screens the story and the sky share a two-column grid: the story column takes `minmax(340px, 40%)` with a left gutter, and the sky fills the rest to the viewport edge, `position: sticky` at full viewport height. The hero is 86svh, each chapter at least 80svh with 12vh vertical padding, and the interactive chapter 115svh so the reader can play before it scrolls away.

After the story, full-width bands take over at the gutter (clamp 20 to 56px). A band head is a two-column grid (0.9fr / 1.1fr) with the headline left and its explanation right, aligned to the baseline end. Results gaps sit in three columns, limits in an auto-fit grid (min 260px, five across at 1200px and up), the build pipeline in four steps on a single track.

Under 900px the sky becomes a fixed backdrop behind the story. Text sits in the lower part of each viewport (hero from 43svh, chapters ending above 14svh) on a soft vertical scrim of Deep Space at 82 to 88%, the neighbourhood moves up to 27svh, the caption moves to the top, and bands collapse to one column with the pipeline turned vertical.

## Elevation & Depth

The page is flat. Depth comes from light, not from lifted surfaces: the galaxy's points are summed additively, tone-mapped so dense regions glow, then a quarter-size blurred copy is added on top as a halo. Zooming into the neighbourhood scales the field 2.6x, drops it to 22% opacity and blurs it 1.5px, pushing it back behind the foreground graph.

### Shadow Vocabulary
- **Button glow** (`box-shadow: 0 8px 28px -10px rgba(122, 162, 255, 0.7)`, hover `0 12px 34px -10px rgba(122, 162, 255, 0.8)`): a soft blue light under the primary button only.
- **Marker knockout** (`box-shadow: 0 0 0 4px #05060a`): cuts the pipeline dots out of their hairline track.
- **Label halo** (SVG `paint-order: stroke`, 6px Deep Space stroke): keeps neighbourhood labels legible over edges.

### Named Rules
**The Light Not Lift Rule.** Nothing casts a dark shadow. The only shadow is blue light under the one primary action.

## Shapes

Round where it is data, square where it is structure. Points, legend swatches, key dots and pipeline markers are circles; rules and bands are straight hairlines with no radius. Interactive surfaces take gently rounded corners: the button at 10px, the skip link at 8px, focus rings and ramp bars at 4px. The ego node and friends in the neighbourhood are circles whose radius encodes attention weight.

## Components

### Buttons
- **Shape:** gently rounded (10px).
- **Primary:** Signal Blue fill, Deep Space text, Inter 600 at 16px, padding 13px 20px, inline GitHub mark at 1.05em. The big variant (18px, 16px 26px) closes the page.
- **Hover / Focus:** lightens to Signal Blue, Lit, rises 1px and the glow widens, over 0.25s on the house ease. Active returns to rest. Focus is a 2px Signal Blue outline at 3px offset.
- **Text link:** Cool Ink, weight 500, a 1px underline in Signal Blue at 60% with 0.25em offset; hover brings the underline to full blue. Used for the secondary action and for in-story controls such as "Reset the neighbourhood".

### Navigation
- **Style:** fixed top bar on a fade from Deep Space at 92% to clear, so the sky shows through. Wordmark (Archivo 700, 17px) with a five-dot mark in community hues joined by blue strokes.
- **Links:** Inter 15px in Muted Ink, Cool Ink on hover; the GitHub link stays Cool Ink with its mark. Under 900px only the GitHub link remains.

### Sky (signature component)
A sticky figure holding the galaxy canvas and the neighbourhood SVG. Its state is set by the chapter in view: community colour, retweet rate, the largest community isolated (others at alpha 14 of 255), model prediction, then the neighbourhood. Each change is one eased tween (900ms, or 1300ms when the camera zooms, ease-out quartic, zoom interpolated in log space). A mono caption along the bottom names the population and the current colouring, with a legend of community swatches or the magma ramp.

### Neighbourhood graph
A 600x600 SVG of a synthetic ego network: the ego in Cool Ink, friends in Friend Slate or Retweet Amber, friends-of-friends in Distant Slate. Ego edges are Signal Blue with width by attention; other edges are hairlines at 22%. Friends are focusable buttons with a large transparent hit ring that shows a faint ring on hover and a blue ring on focus.

### Readout
A hairline-topped block under the interactive chapter: the probability in the Numeral style, a Muted label beneath, and a mono delta in Above Blue or Below Red. Announced politely to assistive technology.

### Charts
Dot plot and diverging bars drawn in SVG on the page ground. Labels in Inter 15px Muted (the best row in Cool Ink 600), values and axes in mono, axes as hairlines, chance as a dashed rule at 45% alpha. Seed runs are Signal Blue dots at 55%, means are 2.5px Cool Ink ticks. Every chart carries a key and a "Show the numbers as a table" disclosure with a hairline-ruled tabular table.

### Band and limit list
Bands sit on Deep Space with a hairline top. Limits are a definition list: each item is a hairline rule, an Archivo 700 term, then Muted body.

## Do's and Don'ts

### Do:
- **Do** paint every surface, including canvas fills, Deep Space (#05060a) exactly.
- **Do** reserve Signal Blue (#7aa2ff) for actions, link underlines, focus and model attention.
- **Do** set measurements in JetBrains Mono with tabular figures, and headline numbers in Archivo 800.
- **Do** draw data points additively so overlaps add up to light, and keep their hues from `web/src/colors.ts`.
- **Do** separate sections with a single hairline (rgba(163, 168, 195, 0.16)), not with tone or boxes.
- **Do** move the sky with one eased tween per state change, and swap instantly under reduced motion.
- **Do** give every chart a text key and a table view of its numbers.

### Don't:
- **Don't** introduce a second interface accent or use community hues for chrome, headings or buttons.
- **Don't** put landing-page content in cards; the sky and the bands are its only containers. (The app's floating controls use translucent blurred panels, rgba(14, 16, 28, 0.78) at 14px radius; that is the app's tool chrome, not a page pattern.)
- **Don't** cast dark drop shadows; the only shadow is the blue glow under the primary button.
- **Don't** animate anything beyond the chapter tweens and the slow drift.
- **Don't** set Inter as the display face or set Archivo with positive tracking.
