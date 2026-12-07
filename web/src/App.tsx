import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import DeckGL from '@deck.gl/react'
import { OrthographicView } from '@deck.gl/core'
import type { PickingInfo } from '@deck.gl/core'
import { ScatterplotLayer, LineLayer } from '@deck.gl/layers'
import { loadGalaxy, neighbours, WORLD } from './data'
import type { Galaxy } from './data'
import { COLOR_MODES, communityColor, computeColors, rampCss } from './colors'
import type { ColorMode } from './colors'
import PersonView from './PersonView'
import ResultsPanel from './ResultsPanel'
import type { Evaluation, FeatureInsight } from './ResultsPanel'
import Tour, { TOUR_KEY, tourSteps } from './Tour'
import { hasPeople } from './people'
import './App.css'

const fmt = new Intl.NumberFormat('en')
const pct = (x: number) => `${Math.round(x * 100)}%`

const PANEL = 332 // panel width + margins; the map is centred in the space beside it

function freeWidth() {
  return window.innerWidth > 720 ? window.innerWidth - PANEL : window.innerWidth
}

function fitZoom() {
  const h = window.innerWidth > 720 ? window.innerHeight : window.innerHeight * 0.54
  return Math.log2(Math.min(freeWidth(), h) / WORLD)
}

function initialTarget(): [number, number, number] {
  // Shift the view centre left by half the panel, in world units, so the cloud sits in the free area.
  const shift = window.innerWidth > 720 ? PANEL / 2 / Math.pow(2, fitZoom()) : 0
  const lift = window.innerWidth > 720 ? 0 : (window.innerHeight * 0.23) / Math.pow(2, fitZoom())
  return [WORLD / 2 - shift, WORLD / 2 + lift, 0]
}

export default function App() {
  const [g, setG] = useState<Galaxy | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [layout, setLayout] = useState<'deepwalk' | 'gnn'>('deepwalk')
  const [mode, setMode] = useState<ColorMode>('community')
  const [focus, setFocus] = useState<number | null>(null)
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [zoom, setZoom] = useState(fitZoom())
  const [showResults, setShowResults] = useState(false)
  const [showTour, setShowTour] = useState(false)

  useEffect(() => {
    loadGalaxy()
      .then((d) => {
        setG(d)
        if (d.layouts.gnn) setLayout('gnn')
        if (!localStorage.getItem(TOUR_KEY)) setShowTour(true)
      })
      .catch((e) => setError(String(e)))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelected(null)
        setFocus(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Displayed positions. On a layout switch they glide from the old layout to the new one.
  // deck.gl's own attribute transitions do not work with binary attributes, so this
  // interpolates the typed array directly (about 400k floats a frame).
  const [positions, setPositions] = useState<Float32Array | null>(null)
  const shown = useRef<Float32Array | null>(null)
  useEffect(() => {
    if (!g) return
    const to = g.layouts[layout]
    const from = shown.current
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!from || from.length !== to.length || reduce) {
      shown.current = to
      setPositions(to)
      return
    }
    const t0 = performance.now()
    const D = 900
    let raf = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / D)
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 // ease in-out cubic
      // A fresh array each frame: deck.gl re-uploads an attribute when its reference changes.
      const out = t >= 1 ? to : new Float32Array(to.length)
      if (t < 1) for (let i = 0; i < out.length; i++) out[i] = from[i] + (to[i] - from[i]) * e
      shown.current = out
      setPositions(out)
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [g, layout])

  const colors = useMemo(() => (g ? computeColors(g, mode, focus) : null), [g, mode, focus])
  const nbrs = useMemo(() => (g && selected !== null ? Array.from(neighbours(g, selected)) : []), [g, selected])

  const onHover = useCallback((info: PickingInfo) => {
    setHover(info.index >= 0 ? { i: info.index, x: info.x, y: info.y } : null)
  }, [])

  if (error) return <div className="center">Could not load the galaxy data: {error}</div>
  if (!g || !positions || !colors) return <div className="center loading">Loading the galaxy…</div>

  // Point size grows gently with zoom so the overview stays a cloud and close-ups stay readable.
  const radius = Math.max(0.8, Math.min(6, 1.1 * Math.pow(2, (zoom - fitZoom()) * 0.45)))

  const pos = (i: number): [number, number] => [positions[2 * i], positions[2 * i + 1]]
  const layers = [
    new ScatterplotLayer({
      id: 'points',
      data: {
        length: g.n,
        attributes: {
          getPosition: { value: positions, size: 2 },
          getFillColor: { value: colors, size: 4, normalized: true },
        },
      },
      radiusUnits: 'pixels',
      getRadius: radius,
      updateTriggers: { getRadius: radius },
      pickable: true,
      autoHighlight: true,
      highlightColor: [255, 255, 255, 255],
      onHover,
      onClick: (info: PickingInfo) => setSelected(info.index >= 0 ? info.index : null),
      parameters: { depthWriteEnabled: false },
    }),
    selected !== null &&
      new LineLayer<number>({
        id: 'friend-links',
        data: nbrs,
        getSourcePosition: () => pos(selected),
        getTargetPosition: (j) => pos(j),
        getColor: [255, 255, 255, 90],
        getWidth: 1,
        updateTriggers: { getSourcePosition: [selected, layout], getTargetPosition: [selected, layout] },
      }),
    selected !== null &&
      new ScatterplotLayer<number>({
        id: 'friends',
        data: nbrs,
        getPosition: (j) => pos(j),
        getFillColor: (j) => [...communityColor(g.community[j]), 255],
        getLineColor: [255, 255, 255, 220],
        stroked: true,
        lineWidthUnits: 'pixels',
        getLineWidth: 1,
        radiusUnits: 'pixels',
        getRadius: radius + 2.5,
        updateTriggers: { getPosition: [layout], getRadius: radius },
      }),
    selected !== null &&
      new ScatterplotLayer<number>({
        id: 'selected',
        data: [selected],
        getPosition: (j) => pos(j),
        getFillColor: [255, 255, 255, 255],
        getLineColor: [255, 255, 255, 120],
        stroked: true,
        lineWidthUnits: 'pixels',
        getLineWidth: 6,
        radiusUnits: 'pixels',
        getRadius: radius + 5,
        updateTriggers: { getPosition: [layout], getRadius: radius },
      }),
  ]

  const s = g.manifest.stats
  const top = s.top_communities.slice(0, 12)
  const modes = COLOR_MODES.filter((m) => m.id !== 'pred' || g.pred)
  const modeInfo = COLOR_MODES.find((m) => m.id === mode)!

  return (
    <div className="app">
      <div className="map-anchor" data-tour="map" aria-hidden />
      <DeckGL
        views={new OrthographicView({ id: 'map' })}
        initialViewState={{
          target: initialTarget(),
          zoom: fitZoom(),
          minZoom: fitZoom() - 1,
          maxZoom: fitZoom() + 9,
        }}
        controller={{ doubleClickZoom: true, inertia: true }}
        pickingRadius={6}
        onViewStateChange={({ viewState }) => setZoom((viewState as { zoom: number }).zoom)}
        layers={layers}
        getCursor={({ isHovering }) => (isHovering ? 'pointer' : 'grab')}
      />

      <aside className="panel" aria-label="Galaxy controls">
        <header>
          <div className="title-row">
            <h1>graph-galaxy</h1>
            <button className="link" onClick={() => setShowTour(true)}>
              Tour
            </button>
          </div>
          <p className="sub">
            {fmt.format(s.ego_users)} Weibo users, placed by{' '}
            {layout === 'gnn' ? 'what the GNN learned about them' : 'where they sit in the network'}.
          </p>
          <button className="results-btn" data-tour="results" onClick={() => setShowResults(true)}>
            How good is this?
          </button>
        </header>

        <section>
          <h2>Layout</h2>
          <div className="seg" role="radiogroup" aria-label="Layout" data-tour="layout">
            <button
              role="radio"
              aria-checked={layout === 'deepwalk'}
              className={layout === 'deepwalk' ? 'on' : ''}
              onClick={() => setLayout('deepwalk')}
            >
              Network position
            </button>
            <button
              role="radio"
              aria-checked={layout === 'gnn'}
              className={layout === 'gnn' ? 'on' : ''}
              disabled={!g.layouts.gnn}
              title={g.layouts.gnn ? undefined : 'Needs a trained GAT (run Phase 2 with --ckpt)'}
              onClick={() => setLayout('gnn')}
            >
              GNN embedding
            </button>
          </div>
        </section>

        <section>
          <h2>Colour by</h2>
          <div className="chips" data-tour="color">
            {modes.map((m) => (
              <button
                key={m.id}
                className={mode === m.id ? 'chip on' : 'chip'}
                onClick={() => setMode(m.id)}
                aria-pressed={mode === m.id}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="hint">{modeInfo.hint}</p>
          {mode !== 'community' && (
            <div className="rampbar" aria-hidden>
              <span
                style={{ background: `linear-gradient(90deg, ${[0, 0.2, 0.4, 0.6, 0.8, 1].map(rampCss).join(',')})` }}
              />
              <div className="ends">
                <small>low</small>
                <small>high</small>
              </div>
            </div>
          )}
        </section>

        <section>
          <h2>Largest communities</h2>
          <ul className="legend" data-tour="legend">
            {top.map((c) => (
              <li key={c.community}>
                <button
                  className={focus === c.community ? 'on' : ''}
                  onClick={() => setFocus(focus === c.community ? null : c.community)}
                  aria-pressed={focus === c.community}
                  aria-label={`Community ${c.community + 1}: ${fmt.format(c.ego_users)} users, retweet rate ${pct(c.label_rate)}`}
                >
                  <i style={{ background: `rgb(${communityColor(c.community).join(',')})` }} />
                  <span className="name">#{c.community + 1}</span>
                  <span className="num">{fmt.format(c.ego_users)}</span>
                  <span className="num" title="Retweet rate">
                    {pct(c.label_rate)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="hint">
            Users and retweet rate per community. {fmt.format(s.communities_total)} communities in total; click one
            to isolate it, Esc clears.
          </p>
        </section>

        {selected !== null && (
          <section className="card" aria-live="polite">
            <h2>Selected user</h2>
            <dl>
              <dt>Community</dt>
              <dd>#{g.community[selected] + 1}</dd>
              <dt>Connections</dt>
              <dd>{fmt.format(g.degree[selected])}</dd>
              <dt>Cascades seen</dt>
              <dd>{g.nInstances[selected]}</dd>
              <dt>Retweeted</dt>
              <dd>{pct(g.labelRate[selected])}</dd>
              <dt>Active friends</dt>
              <dd>{pct(g.activeFrac[selected])}</dd>
              {g.pred && (
                <>
                  <dt>GNN prediction</dt>
                  <dd>{pct(g.pred[selected])}</dd>
                </>
              )}
              <dt>Friends shown</dt>
              <dd>
                {nbrs.length}
                {nbrs.length >= g.manifest.max_neighbors ? ' (top by degree)' : ''}
              </dd>
            </dl>
          </section>
        )}

        <footer>
          Data: DeepInf Weibo release (Qiu et al. 2018), research use. Retweet rates follow DeepInf’s balanced
          sample (25% positive), not Weibo’s real rate.
        </footer>
      </aside>

      {hover && hover.i !== selected && (
        <div className="tip" style={{ left: hover.x + 14, top: hover.y + 14 }} role="tooltip">
          <b>Community #{g.community[hover.i] + 1}</b>
          <span>
            {fmt.format(g.degree[hover.i])} connections · retweeted {pct(g.labelRate[hover.i])}
          </span>
          {g.pred && <span>GNN prediction {pct(g.pred[hover.i])}</span>}
          <small>Click to show friends</small>
        </div>
      )}

      {selected !== null && hasPeople(g.manifest) && (
        <PersonView
          manifest={g.manifest}
          point={selected}
          onSelectPoint={(p) => setSelected(p)}
          onClose={() => setSelected(null)}
        />
      )}

      {showResults && (
        <ResultsPanel
          evaluation={(g.manifest as { evaluation?: Evaluation | null }).evaluation ?? null}
          features={(g.manifest as { features?: FeatureInsight[] | null }).features ?? null}
          onClose={() => setShowResults(false)}
        />
      )}

      {showTour && (
        <Tour
          steps={tourSteps(fmt.format(g.n), !!g.layouts.gnn, hasPeople(g.manifest))}
          onClose={() => {
            localStorage.setItem(TOUR_KEY, '1')
            setShowTour(false)
          }}
        />
      )}

      <div className="hud" aria-hidden>
        scroll to zoom · drag to pan · click a star
      </div>
    </div>
  )
}
