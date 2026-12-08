import './site.css'
import { Sky, type GalaxyData, type SkyMode } from './galaxy'
import { Hood } from './hood'
import { featureBars, numbersTable, scoreboard, type Results } from './charts'
import { COMMUNITY_PALETTE, rampCss } from '../src/colors'

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T
const fill = (key: string, text: string) =>
  document.querySelectorAll<HTMLElement>(`[data-fill="${key}"]`).forEach((n) => (n.textContent = text))
const fmt = new Intl.NumberFormat('en')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const narrowQ = matchMedia('(max-width: 900px)')

type State = SkyMode | 'hood' | 'try'
const CAPTIONS: Record<State, string> = {
  community: 'colour: community',
  retweet: 'colour: share of cascades joined',
  isolate: 'community 1 alone, the rest dimmed',
  pred: 'colour: model’s mean prediction',
  hood: 'one synthetic neighbourhood · the real model',
  try: 'select a friend to flip them',
}

async function main() {
  const sky = $('.sky')
  const canvas = $<HTMLCanvasElement>('.galaxy')
  const legend = $('.legend')
  const [galaxy, results] = await Promise.all([
    fetch('./data/galaxy.json').then((r) => r.json() as Promise<GalaxyData>),
    fetch('./data/results.json').then((r) => r.json() as Promise<Results>),
  ])

  // ---- numbers in the copy come from the data, never typed twice ----
  const m = results.models
  fill('gat-pct', `${Math.round(m.gat.auc_roc * 100)}%`)
  fill('lr-pct', `${Math.round(m.logreg_vf.auc_roc * 100)}%`)
  fill('instances', fmt.format(results.instances))
  fill('comm-total', String(galaxy.communities_total))
  fill('left-out', `${(((galaxy.users - galaxy.users_shown) / galaxy.users) * 100).toFixed(1)}%`)
  fill('comm1-users', fmt.format(galaxy.communities[0].users))
  fill('iso-users', fmt.format(galaxy.communities[0].users))
  fill('iso-rate', `${Math.round(galaxy.communities[0].retweet_rate * 100)}%`)
  const rates = galaxy.communities.filter((c) => c.users >= 1000)
  const hiC = rates.reduce((a, b) => (b.retweet_rate > a.retweet_rate ? b : a))
  const loC = rates.reduce((a, b) => (b.retweet_rate < a.retweet_rate ? b : a))
  fill('comm-rates', `from ${Math.round(hiC.retweet_rate * 100)}% in community ${hiC.rank} to ${Math.round(loC.retweet_rate * 100)}% in community ${loC.rank}`)
  const gap = (key: string, a: string, b: string) => {
    const d = m[a].per_seed.map((v, i) => v - m[b].per_seed[i])
    const mean = d.reduce((p, v) => p + v, 0) / d.length
    fill(key, `+${mean.toFixed(3)}`)
    fill(key + '-range', `${Math.min(...d).toFixed(3)} to ${Math.max(...d).toFixed(3)} across the three runs`)
  }
  gap('gap-gat-lr', 'gat', 'logreg_vf')
  gap('gap-gat-gcn', 'gat', 'gcn')
  gap('gap-dw', 'gat_dw', 'gat')

  // ---- charts ----
  const drawCharts = () => {
    scoreboard($('.scoreboard'), results, narrowQ.matches)
    featureBars($('.features'), results, narrowQ.matches)
  }
  drawCharts()
  numbersTable($<HTMLTableElement>('.numbers'), results)
  narrowQ.addEventListener('change', drawCharts)

  // ---- the sky ----
  const s = new Sky(canvas, galaxy, narrowQ.matches ? 26000 : 52000)
  const frameFor = () =>
    narrowQ.matches ? { top: 0.16, bottom: 0.38, left: 0.05, right: 0.95 } : { top: 0.1, bottom: 0.86, left: 0.05, right: 0.95 }
  s.frame = frameFor()
  s.resize()
  narrowQ.addEventListener('change', () => {
    s.frame = frameFor()
    s.resize()
  })
  const [pLo, pHi] = s.predRange
  const legendFor = (state: State) => {
    if (state === 'isolate')
      return `<span class="sw" style="background:rgb(${COMMUNITY_PALETTE[0].join(',')})"></span> community 1`
    if (state === 'community')
      return `<span class="swatches">${COMMUNITY_PALETTE.slice(0, 8)
        .map((c) => `<span class="sw" style="background:rgb(${c.join(',')})"></span>`)
        .join('')}</span> 8 largest`
    if (state === 'retweet' || state === 'pred') {
      const stops = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => rampCss(t)).join(',')
      const [a, b] = state === 'retweet' ? ['0%', '100%'] : [`${Math.round(pLo * 100)}%`, `${Math.round(pHi * 100)}%`]
      return `${a} <span class="ramp" style="background:linear-gradient(90deg,${stops})"></span> ${b}`
    }
    return `<span class="sw" style="background:#ffc43d"></span> retweeted · wider line = more attention`
  }
  const caption = (state: State) =>
    state === 'hood' || state === 'try' ? CAPTIONS[state] : `${fmt.format(galaxy.users)} Weibo users, placed by a graph neural network · ${CAPTIONS[state]}`

  const hood = new Hood($<SVGSVGElement>('.hood'))
  let hoodStarted = false
  hood.onPrediction = (p) => {
    if ('error' in p) {
      fill('prob', '—')
      fill('delta', '(the model could not load in this browser)')
      return
    }
    fill('prob', `${Math.round(p.prob * 100)}%`)
    fill('n-active', String(p.activeFriends))
    const d = Math.round((p.prob - p.base) * 100)
    const delta = document.querySelector<HTMLElement>('[data-fill="delta"]')!
    delta.textContent = d === 0 ? '' : `${d > 0 ? '+' : '−'}${Math.abs(d)} point${Math.abs(d) === 1 ? "" : "s"} from the start`
    delta.className = d > 0 ? 'delta up' : d < 0 ? 'delta down' : 'delta'
  }
  $('[data-action="reset"]').addEventListener('click', () => hood.reset())

  let current: State | null = null
  const setState = (state: State) => {
    if (state === current) return
    current = state
    sky.dataset.state = state
    if (state === 'community' || state === 'retweet' || state === 'isolate' || state === 'pred') s.setMode(state, reduced)
    fill('caption', caption(state))
    legend.innerHTML = legendFor(state)
    if ((state === 'hood' || state === 'try') && !hoodStarted) {
      hoodStarted = true
      void hood.run()
    }
  }
  setState('community')

  // The chapter crossing the middle of the viewport owns the sky.
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) setState((e.target as HTMLElement).dataset.state as State)
    },
    { rootMargin: '-45% 0px -45% 0px' },
  )
  document.querySelectorAll('.story [data-state]').forEach((n) => io.observe(n))
  // Warm the model up one chapter early, so the neighbourhood is scored on arrival.
  const warm = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && !hoodStarted) {
      hoodStarted = true
      void hood.run()
      warm.disconnect()
    }
  }, { rootMargin: '0px 0px 100% 0px' })
  warm.observe($('[data-state="hood"]'))

  let t = 0
  new ResizeObserver(() => {
    clearTimeout(t)
    t = window.setTimeout(() => s.resize(), 120)
  }).observe(canvas)
}

main().catch((e) => {
  console.error(e)
  fill('caption', 'The map could not load. The results below still stand.')
})
