// The pinned map: dots scattered inside the published density cells of the GNN layout.
// Cell totals are real; where a dot sits inside its cell is random (no dot is a person).

import { COMMUNITY, DIM, OTHER, seq } from './palette'

export type GalaxyData = {
  grid: number
  users: number
  users_shown: number
  communities_total: number
  communities: { rank: number; users: number; retweet_rate: number }[]
  cell: number[]
  n: number[]
  comm: number[][]
  retweet: number[]
  pred: number[]
}

export type SkyMode = 'community' | 'retweet' | 'isolate' | 'pred'
type View = { cx: number; cy: number; k: number }

/** Small deterministic RNG so the sky looks the same on every visit. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4)

export class Sky {
  private ctx: CanvasRenderingContext2D
  private glow: HTMLCanvasElement
  private pts: HTMLCanvasElement
  private view: View = { cx: 0.5, cy: 0.5, k: 1 }
  private views!: Record<SkyMode, View>
  private x: Float32Array
  private y: Float32Array
  private cur: Float32Array
  private from: Float32Array
  private targets: Record<SkyMode, Float32Array>
  private count: number
  private anim = 0
  private predLo = 0
  private predHi = 1
  mode: SkyMode = 'community'
  /** Where the dots are fitted, as fractions of the canvas. */
  frame = { top: 0.08, bottom: 0.88, left: 0.04, right: 0.96 }
  private box = { x0: 0, x1: 1, y0: 0, y1: 1 }

  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, data: GalaxyData, budget: number) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.glow = document.createElement('canvas')
    this.pts = document.createElement('canvas')
    const rand = mulberry32(20261207)
    const scale = budget / data.users_shown
    const xs: number[] = [], ys: number[] = [], ci: number[] = [], rt: number[] = [], pr: number[] = []
    const preds = [...data.pred].sort((a, b) => a - b)
    this.predLo = preds[Math.floor(preds.length * 0.05)]
    this.predHi = preds[Math.floor(preds.length * 0.95)]
    for (let k = 0; k < data.cell.length; k++) {
      const col = data.cell[k] % data.grid
      const row = Math.floor(data.cell[k] / data.grid)
      const want = data.n[k] * scale
      const m = Math.floor(want) + (rand() < want - Math.floor(want) ? 1 : 0)
      const counts = data.comm[k]
      for (let j = 0; j < m; j++) {
        xs.push((col + rand()) / data.grid)
        ys.push(1 - (row + rand()) / data.grid) // UMAP y points up
        let r = rand() * data.n[k]
        let c = 0
        while (c < counts.length - 1 && r >= counts[c]) r -= counts[c++]
        ci.push(c)
        rt.push(data.retweet[k])
        pr.push(data.pred[k])
      }
    }
    this.count = xs.length
    // Fit the occupied area, not the empty square around it (1st-99th percentile).
    const q = (a: number[], f: number) => [...a].sort((p, r) => p - r)[Math.floor(a.length * f)]
    this.box = { x0: q(xs, 0.005), x1: q(xs, 0.995), y0: q(ys, 0.005), y1: q(ys, 0.995) }
    this.x = Float32Array.from(xs)
    this.y = Float32Array.from(ys)
    const nComm = Math.min(COMMUNITY.length, data.comm[0].length - 1) // last slot is "other"
    const make = (f: (i: number) => [number, number, number]) => {
      const a = new Float32Array(this.count * 3)
      for (let i = 0; i < this.count; i++) a.set(f(i), i * 3)
      return a
    }
    // "isolate": the largest community alone, everyone else dimmed to pale grey.
    this.targets = {
      community: make((i) => (ci[i] < nComm ? COMMUNITY[ci[i]] : OTHER)),
      retweet: make((i) => seq(rt[i])),
      isolate: make((i) => (ci[i] === 0 ? COMMUNITY[0] : DIM)),
      pred: make((i) => seq((pr[i] - this.predLo) / (this.predHi - this.predLo))),
    }
    // Camera: the whole map, or framed on the isolated community (its 2nd-98th percentile).
    const whole: View = { cx: (this.box.x0 + this.box.x1) / 2, cy: (this.box.y0 + this.box.y1) / 2, k: 1 }
    const fx = xs.filter((_, i) => ci[i] === 0), fy = ys.filter((_, i) => ci[i] === 0)
    const f = { x0: q(fx, 0.02), x1: q(fx, 0.98), y0: q(fy, 0.02), y1: q(fy, 0.98) }
    const k = Math.min(3, 0.9 * Math.min((this.box.x1 - this.box.x0) / (f.x1 - f.x0), (this.box.y1 - this.box.y0) / (f.y1 - f.y0)))
    this.views = { community: whole, retweet: whole, pred: whole, isolate: { cx: (f.x0 + f.x1) / 2, cy: (f.y0 + f.y1) / 2, k: Math.max(1, k) } }
    this.view = { ...whole }
    this.cur = Float32Array.from(this.targets.community)
    this.from = new Float32Array(this.cur)
    this.resize()
  }

  /** The prediction range the colour ramp spans (5th to 95th percentile of cells). */
  get predRange() {
    return [this.predLo, this.predHi]
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const { width, height } = this.canvas.getBoundingClientRect()
    this.canvas.width = Math.max(1, Math.round(width * dpr))
    this.canvas.height = Math.max(1, Math.round(height * dpr))
    this.pts.width = this.canvas.width
    this.pts.height = this.canvas.height
    this.glow.width = Math.ceil(this.canvas.width / 4)
    this.glow.height = Math.ceil(this.canvas.height / 4)
    this.draw()
  }

  setMode(mode: SkyMode, instant = false) {
    if (mode === this.mode) return
    this.mode = mode
    cancelAnimationFrame(this.anim)
    const target = this.targets[mode]
    const v1 = this.views[mode]
    if (instant) {
      this.cur.set(target)
      this.view = { ...v1 }
      this.draw()
      return
    }
    this.from.set(this.cur)
    const v0 = { ...this.view }
    const start = performance.now()
    const dur = v0.k !== v1.k ? 1300 : 900
    const step = (now: number) => {
      const t = easeOut(Math.min(1, (now - start) / dur))
      for (let i = 0; i < this.cur.length; i++) this.cur[i] = this.from[i] + (target[i] - this.from[i]) * t
      // Zoom in log space so the camera moves at an even pace.
      this.view = {
        cx: v0.cx + (v1.cx - v0.cx) * t,
        cy: v0.cy + (v1.cy - v0.cy) * t,
        k: Math.exp(Math.log(v0.k) + (Math.log(v1.k) - Math.log(v0.k)) * t),
      }
      this.draw()
      if (t < 1) this.anim = requestAnimationFrame(step)
    }
    this.anim = requestAnimationFrame(step)
  }

  draw() {
    const { width: W, height: H } = this.canvas
    const img = this.ctx.createImageData(W, H)
    // Per pixel: summed colour and how many dots landed there.
    const acc = new Float32Array(W * H * 3)
    const hits = new Float32Array(W * H)
    const fw = (this.frame.right - this.frame.left) * W
    const fh = (this.frame.bottom - this.frame.top) * H
    const bw = this.box.x1 - this.box.x0, bh = this.box.y1 - this.box.y0
    const side = Math.min(fw / bw, fh / bh)
    // Screen centre of the frame; the view's centre lands there, scaled by its zoom.
    const fcx = this.frame.left * W + fw / 2
    const fcy = this.frame.top * H + fh / 2
    const s = side * this.view.k
    for (let i = 0; i < this.count; i++) {
      const px = (fcx + (this.x[i] - this.view.cx) * s) | 0
      const py = (fcy + (this.y[i] - this.view.cy) * s) | 0
      if (px < 0 || py < 0 || px >= W - 1 || py >= H - 1) continue
      const r = this.cur[i * 3], g = this.cur[i * 3 + 1], b = this.cur[i * 3 + 2]
      // 2x2 splat: a dot stays visible at any pixel ratio.
      for (const o of [0, 1, W, W + 1]) {
        const p = py * W + px + o
        acc[p * 3] += r; acc[p * 3 + 1] += g; acc[p * 3 + 2] += b
        hits[p] += 1
      }
    }
    const d = img.data
    for (let p = 0, q = 0; p < hits.length; p++, q += 4) {
      const n = hits[p]
      if (!n) continue
      // Ink on paper: the dots' mean colour, more opaque where they pile up.
      d[q] = acc[p * 3] / n
      d[q + 1] = acc[p * 3 + 1] / n
      d[q + 2] = acc[p * 3 + 2] / n
      d[q + 3] = 255 * (1 - Math.exp(-n * 1.5))
    }
    this.pts.getContext('2d')!.putImageData(img, 0, 0)
    const gctx = this.glow.getContext('2d')!
    gctx.clearRect(0, 0, this.glow.width, this.glow.height)
    gctx.drawImage(this.pts, 0, 0, this.glow.width, this.glow.height)
    const ctx = this.ctx
    ctx.save()
    ctx.fillStyle = '#ffffff' // the page's own canvas, exactly
    ctx.fillRect(0, 0, W, H)
    // A soft tint under the dots: the points blurred at quarter size.
    ctx.globalAlpha = 0.28
    ctx.filter = `blur(${Math.round(Math.min(W, H) / 120)}px)`
    ctx.drawImage(this.glow, 0, 0, W, H)
    ctx.globalAlpha = 1
    ctx.filter = 'none'
    ctx.drawImage(this.pts, 0, 0)
    ctx.restore()
  }
}
