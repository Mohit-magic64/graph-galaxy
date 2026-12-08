import { ABOVE, BELOW } from './palette'
// The two results charts, drawn as SVG from results.json.

import { FEATURE_LABELS } from '../src/featureLabels'

export type Results = {
  instances: number
  positive_rate: number
  seeds: number[]
  models: Record<string, { auc_roc: number; auc_roc_std: number; auc_pr: number; auc_pr_std: number; per_seed: number[] }>
  features: { feature: string; auc: number; mean_retweeted: number; mean_not: number }[]
}

export const MODEL_LABELS: Record<string, string> = {
  heuristic: 'Share of friends who retweeted',
  logreg: 'Logistic regression',
  logreg_vf: 'Logistic regression + profile',
  gcn: 'GCN (averages friends)',
  gat: 'GAT (attention)',
  gat_dw: 'GAT + network position',
}
const GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Ignores the network', ids: ['heuristic', 'logreg', 'logreg_vf'] },
  { title: 'Graph neural networks', ids: ['gcn', 'gat', 'gat_dw'] },
]

const NS = 'http://www.w3.org/2000/svg'
function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string) {
  const e = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  if (text !== undefined) e.textContent = text
  return e
}
const pct = (x: number) => `${(x * 100).toFixed(1)}%`

/** Dot plot: one row per model, a dot per seed and a tick at the mean, on a shared AUC axis. */
export function scoreboard(host: HTMLElement, r: Results, narrow: boolean) {
  host.textContent = ''
  const W = narrow ? 360 : 1000
  const labelW = narrow ? 0 : 300
  const valueW = narrow ? 56 : 80
  const rowH = narrow ? 58 : 46
  const groupH = 34
  const lo = 0.4, hi = 0.85
  const plotL = labelW, plotR = W - valueW
  const sx = (v: number) => plotL + ((v - lo) / (hi - lo)) * (plotR - plotL)
  const rows = GROUPS.flatMap((g) => g.ids).length
  const H = 30 + rows * rowH + GROUPS.length * groupH + 10
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' })
  const axis = el('g', { class: 'sb-axis' })
  for (const t of [0.4, 0.5, 0.6, 0.7, 0.8]) {
    axis.append(el('line', { x1: sx(t), x2: sx(t), y1: 26, y2: H - 6, class: t === 0.5 ? 'chance' : '' }))
    axis.append(el('text', { x: sx(t), y: 14, 'text-anchor': 'middle' }, t === 0.5 ? '0.5 coin flip' : t.toFixed(1)))
  }
  svg.append(axis)
  const best = Object.entries(r.models).sort((a, b) => b[1].auc_roc - a[1].auc_roc)[0][0]
  let y = 30
  for (const g of GROUPS) {
    svg.append(el('text', { x: narrow ? 0 : 0, y: y + 22, class: 'sb-group' }, g.title))
    y += groupH
    for (const id of g.ids) {
      const m = r.models[id]
      if (!m) continue
      const row = el('g', { class: id === best ? 'sb-row best' : 'sb-row', tabindex: 0 })
      const label = MODEL_LABELS[id] ?? id
      row.setAttribute('aria-label', `${label}: mean ${m.auc_roc.toFixed(3)}, runs ${m.per_seed.map((v) => v.toFixed(3)).join(', ')}`)
      row.setAttribute('role', 'img')
      const cy = narrow ? y + rowH - 16 : y + rowH / 2
      row.append(el('rect', { x: 0, y, width: W, height: rowH, rx: 6, class: 'sb-hit' }))
      row.append(el('text', narrow ? { x: 0, y: y + 18, class: 'sb-label' } : { x: 0, y: cy + 5, class: 'sb-label' }, label))
      row.append(el('line', { x1: sx(lo), x2: sx(hi), y1: cy, y2: cy, class: 'sb-track' }))
      for (const v of m.per_seed) row.append(el('circle', { cx: sx(v), cy, r: 5, class: 'sb-seed' }))
      row.append(el('line', { x1: sx(m.auc_roc), x2: sx(m.auc_roc), y1: cy - 10, y2: cy + 10, class: 'sb-mean' }))
      row.append(el('text', { x: W, y: cy + 5, 'text-anchor': 'end', class: 'sb-value' }, m.auc_roc.toFixed(3)))
      const tip = el('text', { x: sx(m.auc_roc), y: cy - 14, 'text-anchor': 'middle', class: 'sb-tip', visibility: 'hidden' },
        `runs ${m.per_seed.map((v) => v.toFixed(3)).join(' · ')}`)
      row.append(tip)
      const show = (on: boolean) => tip.setAttribute('visibility', on ? 'visible' : 'hidden')
      row.addEventListener('mouseenter', () => show(true))
      row.addEventListener('mouseleave', () => show(false))
      row.addEventListener('focus', () => show(true))
      row.addEventListener('blur', () => show(false))
      svg.append(row)
      y += rowH
    }
  }
  host.append(svg)
}

export function numbersTable(table: HTMLTableElement, r: Results) {
  const head = '<thead><tr><th>Model</th><th>AUC-ROC</th><th>± sd</th><th>AUC-PR</th><th>Runs</th></tr></thead>'
  const body = GROUPS.flatMap((g) => g.ids)
    .filter((id) => r.models[id])
    .map((id) => {
      const m = r.models[id]
      return `<tr><td>${MODEL_LABELS[id] ?? id}</td><td>${m.auc_roc.toFixed(3)}</td><td>${m.auc_roc_std.toFixed(3)}</td><td>${m.auc_pr.toFixed(3)}</td><td>${m.per_seed.map((v) => v.toFixed(3)).join(', ')}</td></tr>`
    })
    .join('')
  table.innerHTML = head + `<tbody>${body}</tbody>`
}

/** Diverging bars around 0.5: blue = more of it, more retweets; red = more of it, fewer. */
export function featureBars(host: HTMLElement, r: Results, narrow: boolean) {
  host.textContent = ''
  const feats = [...r.features].sort((a, b) => b.auc - a.auc)
  if (!feats.length) return
  const W = narrow ? 360 : 1000
  const labelW = narrow ? 0 : 360
  const rowH = narrow ? 52 : 40
  const span = 0.2
  const plotL = labelW + (narrow ? 0 : 20), plotR = W - (narrow ? 4 : 60)
  const mid = (plotL + plotR) / 2
  const sx = (v: number) => mid + ((v - 0.5) / span) * ((plotR - plotL) / 2)
  const H = 30 + feats.length * rowH
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' })
  const axis = el('g', { class: 'fb-axis' })
  axis.append(el('text', { x: sx(0.3), y: 14, 'text-anchor': 'start' }, '0.30 · less likely'))
  axis.append(el('text', { x: mid, y: 14, 'text-anchor': 'middle' }, '0.5'))
  axis.append(el('text', { x: sx(0.7), y: 14, 'text-anchor': 'end' }, 'more likely · 0.70'))
  svg.append(axis)
  svg.append(el('line', { x1: mid, x2: mid, y1: 22, y2: H, class: 'fb-mid' }))
  feats.forEach((f, i) => {
    const y = 30 + i * rowH
    const cy = narrow ? y + rowH - 14 : y + rowH / 2
    const g = el('g', { class: i === 0 ? 'fb-row top' : 'fb-row' })
    const label = FEATURE_LABELS[f.feature] ?? f.feature
    g.append(el('text', narrow ? { x: 0, y: y + 16, class: 'fb-label' } : { x: 0, y: cy + 5, class: 'fb-label' }, label))
    const up = f.auc >= 0.5
    const x0 = Math.min(sx(f.auc), mid), w = Math.max(1, Math.abs(sx(f.auc) - mid))
    const h = narrow ? 12 : 16
    g.append(el('rect', { x: x0, y: cy - h / 2, width: w, height: h, rx: 3, fill: up ? ABOVE : BELOW }))
    g.append(el('text', { x: up ? sx(f.auc) + 8 : sx(f.auc) - 8, y: cy + 4.5, 'text-anchor': up ? 'start' : 'end', class: 'fb-value' }, f.auc.toFixed(2)))
    svg.append(g)
  })
  host.setAttribute('aria-label', 'Single-feature AUC, 0.5 is a coin flip: ' + feats.map((f) => `${FEATURE_LABELS[f.feature] ?? f.feature} ${f.auc.toFixed(2)}`).join('; '))
  host.append(svg)
}

export { pct }
