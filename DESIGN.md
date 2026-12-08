---
name: graph-galaxy
description: What a graph neural network learns about social influence, shown on its own map of 199,744 Weibo users.
colors:
  accent: "#ff385c"
  accent-active: "#e00b41"
  on-accent: "#ffffff"
  canvas: "#ffffff"
  soft: "#f7f7f7"
  strong: "#f2f2f2"
  hair: "#dddddd"
  hair-soft: "#ebebeb"
  border-strong: "#c1c1c1"
  ink: "#222222"
  body: "#3f3f3f"
  muted: "#6a6a6a"
  up: "#1b64be"
  down: "#c13515"
  node-friend: "#9a9a9a"
  node-distant: "#d0d0d0"
  data-other: "#c1c1c1"
  data-dim: "#e4e4e4"
  cat-blue: "#257de0"
  cat-orange: "#f47230"
  cat-teal: "#00b894"
  cat-amber: "#f2a600"
  cat-pink: "#ee7fac"
  cat-green: "#008a17"
  cat-violet: "#6a4ce2"
  cat-red: "#ec4647"
  seq-1: "#84b9f3"
  seq-2: "#519ced"
  seq-3: "#257de0"
  seq-4: "#1b64be"
  seq-5: "#0f4a96"
  seq-6: "#0e3d7e"
typography:
  display:
    fontFamily: "Inter, -apple-system, system-ui, Roboto, Helvetica Neue, sans-serif"
    fontSize: "clamp(2rem, 3.3vw, 2.75rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Inter, -apple-system, system-ui, Roboto, Helvetica Neue, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Inter, -apple-system, system-ui, Roboto, Helvetica Neue, sans-serif"
    fontSize: "clamp(1.375rem, 1.9vw, 1.75rem)"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  stat:
    fontFamily: "Inter, -apple-system, system-ui, Roboto, Helvetica Neue, sans-serif"
    fontSize: "64px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-1px"
    fontFeature: "tnum"
  result:
    fontFamily: "Inter, -apple-system, system-ui, Roboto, Helvetica Neue, sans-serif"
    fontSize: "40px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.5px"
    fontFeature: "tnum"
  body:
    fontFamily: "Inter, -apple-system, system-ui, Roboto, Helvetica Neue, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  body-small:
    fontFamily: "Inter, -apple-system, system-ui, Roboto, Helvetica Neue, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "Inter, -apple-system, system-ui, Roboto, Helvetica Neue, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.23
rounded:
  focus: "4px"
  sm: "8px"
  md: "14px"
  pill: "9999px"
  dot: "50%"
spacing:
  gutter: "clamp(20px, 4vw, 48px)"
  section: "64px"
  card: "24px"
  grid-gap: "16px"
  band-head: "32px"
  actions-gap: "12px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.sm}"
    padding: "14px 24px"
    height: "48px"
  button-primary-active:
    backgroundColor: "{colors.accent-active}"
    textColor: "{colors.on-accent}"
  button-secondary:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "14px 24px"
    height: "48px"
  button-secondary-hover:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
  button-secondary-active:
    backgroundColor: "{colors.strong}"
    textColor: "{colors.ink}"
  nav-link:
    textColor: "{colors.muted}"
    rounded: "{rounded.pill}"
    padding: "10px 14px"
  nav-link-hover:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
  caption-pill:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  card:
    backgroundColor: "{colors.canvas}"
    rounded: "{rounded.md}"
    padding: "24px"
  readout:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.stat}"
    rounded: "{rounded.md}"
    padding: "20px 24px"
---

# Design System: graph-galaxy

## Overview

**Creative North Star: "The Paper Atlas"**

The landing page is a clean printed map on white. The data is the only colourful thing on it: eight clear category hues and one blue ramp, drawn as ink dots on the page's own white. Everything around the map is plain and calm: a single family (Inter) at modest weights, near-black ink, grey hairlines, and soft rounded cards that hold results, limits and steps. One coral-red accent marks the main action and the "retweeted" state, and nothing else.

The page reads like a friendly reference work. Headings are firm but not shouted. Exactly one style of number is loud (64px bold) and it appears twice: the headline result in the hero and the live prediction in the interactive chapter. Sections follow a steady 64px beat with hairlines between them. Depth is a single gentle lift, used only on things that float over the map.

The interactive app in `web/src/` keeps its own dark-ground palette (`web/src/colors.ts`); this record describes the landing page in `web/site/`, whose data colours live in `web/site/palette.ts`.

**Key Characteristics:**
- White canvas (#ffffff), with soft grey (#f7f7f7) for the closing section and footer.
- One family, Inter, at 400 to 700; tabular figures on by default.
- One accent, used for the primary button and the "retweeted" state only.
- Data dots drawn ink-on-paper: the mean colour per pixel, more opaque where dots pile up, over a faint blurred tint.
- Cards with 14px corners and a 1px hairline, no shadow; buttons at 8px; pills for nav links and map captions.
- One shadow tier, kept for elements floating over the map.

## Colors

White paper and neutral greys, with colour reserved for the data and a single accent.

### Primary
- **Signal Coral** (accent): the solid primary button ("View the code on GitHub") and the fill of friends who retweeted in the neighbourhood graph. Pressed, it deepens to **Signal Coral, Pressed** (accent-active). Text on it is white (on-accent). A 16% tint of it is the text-selection colour.

### Secondary
- **Rise Blue** (up) and **Fall Brick** (down): text colour for the prediction delta in the readout, up or down. Darker than the chart pair so small text stays legible.

### Tertiary
- **The Category Eight** (cat-blue, cat-orange, cat-teal, cat-amber, cat-pink, cat-green, cat-violet, cat-red): communities, in this fixed order, validated for a white surface. Four of them also colour the wordmark's dots. Cat-blue doubles as the scoreboard seed dots and, with cat-red, as the diverging pair in the feature bars (above / below a coin flip). Communities past the eighth take **Pebble** (data-other); everyone dimmed in the isolate view takes **Mist** (data-dim).
- **Single Blue Ramp** (seq-1 to seq-6, light to dark): every continuous measure (retweet rate, model prediction). Its lightest step is still clearly visible on white.

### Neutral
- **Canvas** (canvas): page ground, map ground (the canvas is filled with it exactly), cards, pills, the readout.
- **Soft** (soft): closing section, footer, nav-pill hover, secondary-button hover, scoreboard row hover.
- **Strong** (strong): pressed secondary button, pipeline step-number discs.
- **Hairline** (hair): card borders, section tops, nav bottom.
- **Hairline, Soft** (hair-soft): chart tracks and axes, table rows.
- **Border, Strong** (border-strong): chance line, feature-bar midline, node hover ring.
- **Ink** (ink): headings, emphasised numbers, the ego node, attention edges, focus rings, secondary-button outline.
- **Body** (body): prose. **Muted** (muted): notes, captions, axis labels, nav links at rest.
- **Friend Grey** (node-friend) and **Distant Grey** (node-distant): inactive friends and friends-of-friends in the neighbourhood.

### Named Rules
**The Single Signal Rule.** Signal Coral appears on the primary button and the "retweeted" state only. It is never a heading, link, border, chart series or background.

**The Ink Interface Rule.** Interface states that are not the primary action use Ink and the greys: focus rings, attention edges, outlines, hover fills.

**The Data Owns The Hue Rule.** Every other saturated colour on the page encodes data, from `web/site/palette.ts`.

## Typography

**Display Font:** Inter (self-hosted variable woff2; fallback -apple-system, system-ui, Roboto, Helvetica Neue)
**Body Font:** Inter
**Label/Mono Font:** none; labels and numbers are Inter with tabular figures.

**Character:** One friendly grotesque doing every job, with hierarchy carried by size and weight steps rather than by a second face.

### Hierarchy
- **Display** (700, clamp 2 to 2.75rem, 1.15, -0.02em): the hero question only, max 14ch, balanced.
- **Headline** (700, 28px, 1.25): band titles. The closing call steps up (clamp 1.75 to 2.25rem, 1.2).
- **Title** (600, clamp 1.375 to 1.75rem, 1.2): chapter headings in the scrolling story.
- **Stat** (700, 64px, 1.1, -1px; 52px under 900px): the one loud number. Only the hero result and the live prediction.
- **Result** (700, 40px, 1.1): the three model gaps in their cards.
- **Body** (400, 16px, 1.5): prose in Body grey; lede 1.125rem / 1.55; measure about 30 to 38em.
- **Body Small** (400, 0.875rem, 1.43): notes, card copy, limits, fine print, readout label.
- **Label** (500 to 700, 12 to 13px): map caption, axes, chart group labels (700, uppercase, 0.02em).

### Named Rules
**The One Loud Number Rule.** 64px bold is spent on two numbers in the whole page. Every other figure is 40px or smaller.

**The Modest Weight Rule.** Nothing is heavier than 700, and headings stay at or below 2.75rem.

## Layout

On wide screens a two-column grid puts the story in `minmax(340px, 40%)` at the left gutter and pins the map, `position: sticky` and full viewport height, across the rest. The hero is 86svh with room under the 80px fixed nav; chapters are at least 80svh with 12vh padding; the interactive chapter is 115svh.

After the story, full-width bands run on a 64px section beat with a 1280px content cap. A band head is two columns (0.9fr / 1.1fr), headline left and explanation right. Results gaps sit in three cards, limits in an auto-fit grid (min 220px), the build pipeline in four numbered cards, all on a 16px gap. The close is centred on Soft at 1.5x the section beat.

Under 900px the nav drops to 64px with only the GitHub link, the map becomes a fixed backdrop behind the story, text sits low in each viewport on a white scrim (94 to 96%), the buttons go full width, the neighbourhood moves up to 29svh, captions move to the top-left, and every grid becomes one column.

## Elevation & Depth

Mostly flat. Cards are separated by a 1px hairline, not lifted. One shadow tier exists and is used only for things floating over the map: the caption and legend pills and the live readout.

### Shadow Vocabulary
- **Float** (`box-shadow: rgba(0, 0, 0, 0.02) 0 0 0 1px, rgba(0, 0, 0, 0.04) 0 2px 6px 0, rgba(0, 0, 0, 0.1) 0 4px 8px 0`): caption pills and the readout.
- **Outline** (`box-shadow: inset 0 0 0 1px #222222`): the secondary button's border, drawn inside.

The map's own depth is a faint tint: the dots blurred at quarter size and laid under the sharp dots at 28% opacity. Entering the neighbourhood, the map scales 2.6x and fades fully out.

### Named Rules
**The One Lift Rule.** Only elements over the map float. Anything sitting on the page is a hairline card.

## Shapes

Soft and consistent: 8px on buttons and the skip link, 14px on cards, the hero stat and the readout, full pills on nav links and map captions, circles for data dots, swatches and step numbers. Focus rings take 4px. Chart hit rows use a 6px corner and feature bars 3px.

## Components

### Buttons
- **Shape:** 8px corners, minimum height 48px, padding 14px 24px, Inter 500 at 16px.
- **Primary:** Signal Coral with white text; pressed turns to Signal Coral, Pressed. No hover change.
- **Secondary:** white with an inset 1px Ink outline and Ink text; hover Soft, pressed Strong. Used for "Read the results".
- **Focus:** 2px Ink outline at 2px offset on every interactive element.
- **Text link:** Ink, weight 500, plain underline at 0.2em offset ("Reset the neighbourhood", table toggle).

### Navigation
- **Style:** fixed white bar, 80px (64px narrow), hairline bottom. Wordmark Inter 700 at 18px beside a five-dot mark in Ink and four category hues.
- **Links:** Inter 600 at 16px in Muted, pill-shaped (10px 14px); hover fills Soft and turns Ink. The GitHub link stays Ink with its mark.

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** Canvas.
- **Shadow Strategy:** none; see Elevation.
- **Border:** 1px Hairline.
- **Internal Padding:** 24px (20px 24px for the hero stat).
- **Uses:** chart panels, result gaps, limits, pipeline steps (each with a 32px Strong disc holding its number), the hero stat.

### Map (signature component)
The sticky map holds the dot canvas and the neighbourhood SVG. The chapter in view sets its state: community, retweet rate, largest community isolated (others in Mist), model prediction, then the neighbourhood. Each change is one tween, 900ms, or 1300ms when the camera zooms, ease-out quartic, zoom interpolated in log space. Captions float as white pills with the Float shadow along the bottom (top under 900px): the population and current colouring, and a legend of swatches or the blue ramp.

### Neighbourhood graph
Ego node in Ink, retweeted friends in Signal Coral, other friends in Friend Grey, friends-of-friends in Distant Grey. Ego edges are Ink with width by attention; other edges black at 10%. Labels are Inter 600 with a white paint-order halo. Friends are focusable with a large hit ring: Border, Strong on hover, Ink on focus.

### Readout
A floating white panel (14px, Float shadow): the probability in the Stat style, a Body Small label, and a delta in Rise Blue or Fall Brick, announced politely.

### Charts
Inside cards. Labels Inter 15px in Body (best row Ink 600), values Inter 600, axes 12px Muted on Hairline, Soft tracks, chance as a dashed Border, Strong rule. Seed runs are cat-blue dots at 60%, means 2.5px Ink ticks. Each chart has a key and a "Show the numbers as a table" disclosure.

## Do's and Don'ts

### Do:
- **Do** fill the map canvas with exactly #ffffff so it has no edge against the page.
- **Do** draw data in the Category Eight or the Single Blue Ramp from `web/site/palette.ts`, in their fixed order.
- **Do** hold cards to 14px corners, 1px #dddddd borders and 24px padding.
- **Do** space bands on the 64px beat with a hairline on top.
- **Do** use the Float shadow only on pills and panels over the map.
- **Do** swap map states instantly under reduced motion.
- **Do** give every chart a text key and a table view.

### Don't:
- **Don't** use Signal Coral (#ff385c) for links, headings, borders, chart series or backgrounds.
- **Don't** add a second type family or a weight above 700.
- **Don't** set any number other than the hero result and the live prediction at 64px.
- **Don't** put a shadow on a card that sits on the page.
- **Don't** add ambient motion; the map moves only when a chapter changes.
