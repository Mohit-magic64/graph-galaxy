import { useEffect, useMemo, useState } from 'react'
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force'
import type { SimulationNodeDatum } from 'd3-force'
import type { Manifest } from './data'
import { loadEgoNets } from './people'
import type { EgoNet } from './people'
import { communityColor } from './colors'
import { predict } from './whatif'
import type { Prediction } from './whatif'

const SIZE = 360
const pct = (x: number) => `${Math.round(x * 100)}%`

type Node = SimulationNodeDatum & { i: number }

function layoutNet(net: EgoNet): { x: number; y: number }[] {
  const nodes: Node[] = Array.from({ length: net.n }, (_, i) => ({ i }))
  nodes[0].fx = 0
  nodes[0].fy = 0
  const sim = forceSimulation(nodes)
    .force('link', forceLink(net.edges.map(([s, t]) => ({ source: s, target: t }))).distance(34).strength(0.35))
    .force('charge', forceManyBody().strength(-60))
    .force('collide', forceCollide(9))
    .force('x', forceX(0).strength(0.04))
    .force('y', forceY(0).strength(0.04))
    .stop()
  // Same start positions every time (a circle), so a network always draws the same way.
  nodes.forEach((n, k) => {
    if (k === 0) return
    const a = (2 * Math.PI * k) / net.n
    n.x = Math.cos(a) * 120
    n.y = Math.sin(a) * 120
  })
  for (let t = 0; t < 300; t++) sim.tick()
  const r = Math.max(1, ...nodes.map((n) => Math.hypot(n.x ?? 0, n.y ?? 0)))
  const k = (SIZE / 2 - 18) / r
  return nodes.map((n) => ({ x: SIZE / 2 + (n.x ?? 0) * k, y: SIZE / 2 + (n.y ?? 0) * k }))
}

export default function PersonView({
  manifest,
  point,
  onSelectPoint,
  onClose,
}: {
  manifest: Manifest
  point: number
  onSelectPoint: (p: number) => void
  onClose: () => void
}) {
  const [nets, setNets] = useState<EgoNet[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [which, setWhich] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  // What-if: clicks toggle who had already retweeted, and the model reruns in the browser.
  const [whatIf, setWhatIf] = useState(false)
  const [edited, setEdited] = useState<boolean[] | null>(null)
  const [base, setBase] = useState<Prediction | null>(null) // browser model on the real network
  const [pred, setPred] = useState<Prediction | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setNets(null)
    setWhich(0)
    loadEgoNets(manifest, point)
      .then((n) => live && setNets(n))
      .catch((e) => live && setError(String(e)))
    return () => {
      live = false
    }
  }, [manifest, point])

  const net = nets?.[which] ?? null
  const pos = useMemo(() => (net ? layoutNet(net) : null), [net])

  useEffect(() => {
    setEdited(null)
    setPred(null)
    setBase(null)
  }, [net])

  useEffect(() => {
    if (!whatIf || !net?.features) return
    let live = true
    const act = (edited ?? net.active).map(Number)
    predict(net.adj, act, net.features)
      .then((p) => {
        if (!live) return
        setModelError(null)
        if (!edited) setBase(p)
        setPred(edited ? p : null)
      })
      .catch((e) => live && setModelError(String(e)))
    return () => {
      live = false
    }
  }, [whatIf, net, edited])

  if (error) return <aside className="person">Could not load this person: {error}</aside>
  if (nets && nets.length === 0) {
    const pm = (manifest as { people?: { users_with_records?: number } }).people
    return (
      <aside className="person" aria-label="Person view">
        <header>
          <h2>Person view</h2>
          <button className="close" onClick={onClose} aria-label="Close person view">
            ×
          </button>
        </header>
        <p className="hint">
          This build includes the neighbourhoods of a sample
          {pm?.users_with_records ? ` of ${pm.users_with_records.toLocaleString('en')} people` : ''} to keep the
          download small, and this person is not in it. Their friends are still linked on the map; try another star.
        </p>
      </aside>
    )
  }
  if (!nets || !net || !pos)
    return (
      <aside className="person" aria-busy>
        <p className="hint loading">Loading their ego networks…</p>
      </aside>
    )

  const canWhatIf = !!net.features
  const active = edited ?? net.active
  const attention = pred ? Array.from(pred.attention) : net.attention
  const rollout = pred ? Array.from(pred.rollout) : net.rollout
  const prob = pred ? pred.prob : net.prob
  const maxAtt = Math.max(1e-6, ...attention.slice(1))
  const maxRoll = Math.max(1e-6, ...rollout.slice(1))
  const toggle = (i: number) =>
    setEdited((cur) => {
      const next = [...(cur ?? net.active)]
      next[i] = !next[i]
      return next.every((v, k) => v === net.active[k]) ? null : next
    })
  const changed = edited ? edited.filter((v, k) => v !== net.active[k]).length : 0
  const egoEdges = new Set(net.edges.filter(([s]) => s === 0).map(([, t]) => t))
  const top = rollout
    .map((r, i) => ({ r, i }))
    .slice(1)
    .sort((a, b) => b.r - a.r)
    .slice(0, 5)
  const nActive = active.filter(Boolean).length
  const nActiveFriends = [...egoEdges].filter((t) => active[t]).length
  const right = (prob >= 0.5) === (net.label === 1)
  const delta = pred && base ? pred.prob - base.prob : 0

  return (
    <aside className="person" aria-label="Person view">
      <header>
        <h2>Person view</h2>
        <button className="close" onClick={onClose} aria-label="Close person view">
          ×
        </button>
      </header>

      {nets.length > 1 && (
        <div className="tabs" role="tablist" aria-label="Cascades this person was observed in">
          {nets.map((n, k) => (
            <button key={k} role="tab" aria-selected={k === which} className={k === which ? 'on' : ''} onClick={() => setWhich(k)}>
              Cascade {k + 1}
              <small>{n.label ? 'retweeted' : 'did not'}</small>
            </button>
          ))}
        </div>
      )}

      <div className="verdict">
        <div>
          <small>{pred ? 'What-if prediction' : 'GNN predicted'}</small>
          <b>
            {pct(prob)}
            {pred && base && (
              <span className={Math.round(delta * 100) === 0 ? 'delta' : delta > 0 ? 'delta up' : 'delta down'}>
                {Math.round(delta * 100) === 0
                  ? 'no change'
                  : `${delta > 0 ? '+' : '−'}${Math.abs(Math.round(delta * 100))} pts`}
              </span>
            )}
          </b>
        </div>
        <div>
          <small>Actually</small>
          <b>{net.label ? 'Retweeted' : 'Did not'}</b>
        </div>
        {!pred && <span className={right ? 'tag ok' : 'tag miss'}>{right ? 'model right' : 'model wrong'}</span>}
      </div>

      <div className="whatif-bar">
        <button
          className={whatIf ? 'chip on' : 'chip'}
          aria-pressed={whatIf}
          disabled={!canWhatIf}
          title={canWhatIf ? undefined : 'Re-export the person shards to enable what-if'}
          onClick={() => {
            setWhatIf((w) => !w)
            setEdited(null)
            setPred(null)
          }}
        >
          What if?
        </button>
        {whatIf && (
          <span className="hint">
            {changed
              ? `${changed} change${changed > 1 ? 's' : ''} · `
              : 'Click people to switch whether they had retweeted. '}
            {changed > 0 && (
              <button className="link" onClick={() => setEdited(null)}>
                reset
              </button>
            )}
          </span>
        )}
      </div>
      {modelError && <p className="hint">Model could not run here: {modelError}</p>}

      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Ego network: ${nActiveFriends} of ${egoEdges.size} direct friends already active`}>
        {net.edges.map(([s, t]) => {
          const toEgo = s === 0
          const w = toEgo ? 0.6 + 5.5 * (attention[t] / maxAtt) : 0.6
          return (
            <line
              key={`${s}-${t}`}
              x1={pos[s].x}
              y1={pos[s].y}
              x2={pos[t].x}
              y2={pos[t].y}
              stroke={toEgo ? 'rgba(160,190,255,0.75)' : 'rgba(255,255,255,0.09)'}
              strokeWidth={w}
              strokeLinecap="round"
            />
          )
        })}
        {pos.map((p, i) => {
          const isEgo = i === 0
          const r = isEgo ? 11 : 3 + 9 * Math.sqrt(rollout[i] / maxRoll)
          const ring = net.community[i] === 65535 ? [90, 100, 130] : communityColor(net.community[i])
          const clickable = !isEgo && (whatIf || net.point[i] >= 0)
          const flipped = edited !== null && edited[i] !== net.active[i]
          return (
            <g
              key={i}
              transform={`translate(${p.x},${p.y})`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={clickable ? () => (whatIf ? toggle(i) : onSelectPoint(net.point[i])) : undefined}
              style={{ cursor: clickable ? 'pointer' : 'default' }}
            >
              <circle
                r={r}
                fill={isEgo ? '#ffffff' : active[i] ? '#ffb347' : '#3a4060'}
                stroke={`rgb(${ring.join(',')})`}
                strokeWidth={isEgo ? 0 : 1.6}
                opacity={hover === null || hover === i ? 1 : 0.55}
              />
              {active[i] && !isEgo && <circle r={r + 3} fill="none" stroke="rgba(255,179,71,0.35)" strokeWidth={2} />}
              {flipped && <circle r={r + 6} fill="none" stroke="#ffffff" strokeWidth={1.2} strokeDasharray="2 3" />}
            </g>
          )
        })}
      </svg>

      <p className="hint person-legend">
        <span className="dot amber" /> already retweeted <span className="dot slate" /> not yet · line width = attention
        from this person · size = influence through both layers · ring = community
      </p>

      {hover !== null && hover !== 0 && (
        <p className="hint hover-line" aria-live="polite">
          Node {hover}: {active[hover] ? 'already retweeted' : 'not active'}, {egoEdges.has(hover) ? 'direct friend' : 'friend of a friend'},
          attention {pct(attention[hover])}, influence {pct(rollout[hover])}
          {whatIf ? ' · click to toggle' : net.point[hover] >= 0 ? ' · click to open' : ''}
        </p>
      )}

      <section>
        <h2>Where the model looked</h2>
        <ol className="top">
          {top.map(({ r, i }) => (
            <li key={i}>
              <span className={active[i] ? 'dot amber' : 'dot slate'} />
              <span>{egoEdges.has(i) ? 'Friend' : 'Friend of friend'}</span>
              <span className="num">{pct(r)}</span>
            </li>
          ))}
        </ol>
        <p className="hint">
          {nActiveFriends} of {egoEdges.size} direct friends and {nActive} of {net.n - 1} people in this network had already
          retweeted. Attention shows where the model looks, not proof of cause.
        </p>
      </section>
    </aside>
  )
}
