// Colours for the landing page, which sits on a white canvas. The app keeps its own
// dark-ground palette in src/colors.ts; these are the light-mode equivalents.

type RGB = [number, number, number]

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** Eight categorical hues in fixed order, validated for a white surface. */
export const COMMUNITY: RGB[] = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'].map(hex)
/** Communities past the eighth, and everyone dimmed in the isolate view. */
export const OTHER: RGB = hex('#c1c1c1')
export const DIM: RGB = hex('#e4e4e4')

/** One hue, light to dark: low values stay visible on white (no step lighter than 250). */
const SEQ: RGB[] = ['#84b9f3', '#519ced', '#257de0', '#1b64be', '#0f4a96', '#0e3d7e'].map(hex)

export function seq(t: number): RGB {
  const x = Math.min(1, Math.max(0, t)) * (SEQ.length - 1)
  const i = Math.min(SEQ.length - 2, Math.floor(x))
  const f = x - i
  const a = SEQ[i], b = SEQ[i + 1]
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}

export const seqCss = (t: number) => `rgb(${seq(t).map((v) => v | 0).join(',')})`
export const rgbCss = (c: RGB) => `rgb(${c.join(',')})`

/** Diverging pair for the feature bars, with the neutral midpoint drawn in grey. */
export const ABOVE = '#257de0'
export const BELOW = '#ec4647'
/** The one interface accent: the call to action and the "retweeted" state. */
export const ACCENT = '#ff385c'
