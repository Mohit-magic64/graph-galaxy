import type { Galaxy } from './data'

export type ColorMode = 'community' | 'label_rate' | 'pred' | 'active_frac' | 'degree'

export const COLOR_MODES: { id: ColorMode; label: string; hint: string }[] = [
  { id: 'community', label: 'Community', hint: 'Leiden communities on the 1.6M-user network' },
  { id: 'label_rate', label: 'Retweeted', hint: 'Share of this user’s cascades they actually joined' },
  { id: 'pred', label: 'GNN prediction', hint: 'Mean predicted probability from the trained GAT' },
  { id: 'active_frac', label: 'Active friends', hint: 'Mean share of friends already active when observed' },
  { id: 'degree', label: 'Connections', hint: 'Friends in the stitched network (log scale)' },
]

// Twelve hues picked to stay distinct on a near-black background.
export const COMMUNITY_PALETTE: [number, number, number][] = [
  [255, 99, 132], [54, 197, 240], [255, 196, 61], [120, 220, 140],
  [180, 130, 255], [255, 140, 70], [80, 230, 210], [240, 110, 220],
  [170, 210, 90], [110, 150, 255], [255, 170, 170], [200, 200, 120],
]
export const OTHER: [number, number, number] = [90, 100, 130]

// Perceptual ramp, dark violet -> magenta -> amber -> pale yellow (magma-like).
const RAMP: [number, number, number][] = [
  [40, 20, 80], [110, 30, 130], [190, 50, 120], [245, 100, 80], [252, 175, 70], [250, 240, 160],
]

export function ramp(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t)) * (RAMP.length - 1)
  const i = Math.min(RAMP.length - 2, Math.floor(x))
  const f = x - i
  const a = RAMP[i], b = RAMP[i + 1]
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}

export function rampCss(t: number) {
  const [r, g, b] = ramp(t)
  return `rgb(${r | 0}, ${g | 0}, ${b | 0})`
}

export function communityColor(c: number) {
  return c < COMMUNITY_PALETTE.length ? COMMUNITY_PALETTE[c] : OTHER
}

/** RGBA per point. `focus` = community to isolate (others dimmed), or null. */
export function computeColors(g: Galaxy, mode: ColorMode, focus: number | null): Uint8Array {
  const out = new Uint8Array(g.n * 4)
  let maxLogDeg = 1
  if (mode === 'degree') for (let i = 0; i < g.n; i++) maxLogDeg = Math.max(maxLogDeg, Math.log1p(g.degree[i]))
  for (let i = 0; i < g.n; i++) {
    let c: [number, number, number]
    switch (mode) {
      case 'community': c = communityColor(g.community[i]); break
      case 'label_rate': c = ramp(g.labelRate[i]); break
      case 'pred': c = ramp(g.pred ? g.pred[i] : 0); break
      case 'active_frac': c = ramp(Math.sqrt(g.activeFrac[i])); break
      case 'degree': c = ramp(Math.log1p(g.degree[i]) / maxLogDeg); break
    }
    const dim = focus !== null && g.community[i] !== focus
    out[4 * i] = c[0]
    out[4 * i + 1] = c[1]
    out[4 * i + 2] = c[2]
    out[4 * i + 3] = dim ? 14 : mode === 'community' && g.community[i] >= COMMUNITY_PALETTE.length ? 70 : 170
  }
  return out
}
