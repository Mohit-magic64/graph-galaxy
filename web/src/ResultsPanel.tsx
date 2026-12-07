import { useEffect, useRef, useState } from 'react'

export type Evaluation = {
  source: string
  seeds: number[]
  limit: number | null
  positive_rate: number
  instances: number
  models: { id: string; label: string; auc_roc: number; auc_roc_std: number; auc_pr: number; f1: number }[]
}
export type FeatureInsight = { feature: string; auc: number; mean_retweeted: number; mean_not: number }

const FEATURE_LABELS: Record<string, string> = {
  ego_degree: 'Number of friends',
  active_neighbors: 'Friends who retweeted',
  active_neighbor_frac: 'Share of friends who retweeted',
  active_total: 'Anyone nearby who retweeted',
  active_total_frac: 'Share of network who retweeted',
  active_2hop: 'Friends-of-friends who retweeted',
  active_components: 'Separate groups of retweeting friends',
  active_subgraph_density: 'How tightly retweeting friends know each other',
}

// Validated diverging pair on the panel surface (dataviz validator, dark mode, #0e101a): all checks pass.
const ABOVE = '#338ced'
const BELOW = '#eb6263'

type Row = { key: string; label: string; value: number; detail: string; emphasis?: boolean }

function DivergingBars({ rows, caption }: { rows: Row[]; caption: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const span = Math.max(0.1, Math.ceil(Math.max(...rows.map((r) => Math.abs(r.value - 0.5))) * 20) / 20)
  return (
    <figure className="dbars">
      <figcaption className="sr-only">{caption}</figcaption>
      <div className="dbars-axis" aria-hidden>
        <span>{(0.5 - span).toFixed(2)}</span>
        <span>0.50 random</span>
        <span>{(0.5 + span).toFixed(2)}</span>
      </div>
      {rows.map((r, i) => {
        const w = (Math.abs(r.value - 0.5) / span) * 50
        const up = r.value >= 0.5
        return (
          <div
            key={r.key}
            className={'dbars-row' + (r.emphasis ? ' em' : '')}
            tabIndex={0}
            aria-label={`${r.label}: ${r.value.toFixed(3)}. ${r.detail}`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
          >
            <span className="dbars-label">{r.label}</span>
            <span className="dbars-track">
              <span className="dbars-mid" />
              <span
                className={up ? 'dbars-bar up' : 'dbars-bar down'}
                style={{ width: `${w}%`, [up ? 'left' : 'right']: '50%', background: up ? ABOVE : BELOW }}
              />
              <span className={up ? 'dbars-val up' : 'dbars-val down'} style={{ [up ? 'left' : 'right']: `${50 + w}%` }}>
                {r.value.toFixed(3)}
              </span>
            </span>
            {hover === i && (
              <span className="dbars-tip" role="tooltip">
                <b>{r.label}</b>
                {r.detail}
              </span>
            )}
          </div>
        )
      })}
    </figure>
  )
}

const pct = (x: number) => `${Math.round(x * 100)}%`

export default function ResultsPanel({
  evaluation,
  features,
  onClose,
}: {
  evaluation: Evaluation | null
  features: FeatureInsight[] | null
  onClose: () => void
}) {
  const [table, setTable] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const models = evaluation?.models ?? []
  const gat = models.find((m) => m.id === 'gat')
  const gatDw = models.find((m) => m.id === 'gat_dw')
  const lr = models
    .filter((m) => m.id.startsWith('logreg'))
    .sort((a, b) => b.auc_roc - a.auc_roc)[0]
  const best = [...models].sort((a, b) => b.auc_roc - a.auc_roc)[0]
  const feats = [...(features ?? [])].sort((a, b) => b.auc - a.auc)
  // Clearly below chance, not just noise around 0.5.
  const inverse = feats.filter((f) => f.auc < 0.45)

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="results-title"
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h2 id="results-title">How good is this?</h2>
          <button className="close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        {!evaluation ? (
          <p className="hint">No evaluation results in this build yet (run scripts/phase1.py, then export_web.py).</p>
        ) : (
          <>
            {gat && lr && (
              <p className="lede">
                Shown a random retweeter and a random non-retweeter it has never seen, the GAT ranks the retweeter higher{' '}
                <b>{pct(gat.auc_roc)}</b> of the time. Logistic regression on the same features manages{' '}
                <b>{pct(lr.auc_roc)}</b>, and a coin flip 50%.
                {gatDw && gatDw.auc_roc > gat.auc_roc && <> Adding each person’s position in the wider network (DeepWalk) lifts it to <b>{pct(gatDw.auc_roc)}</b>.</>}
                {gat.auc_roc - lr.auc_roc < 0.01 && ' The graph adds little here.'}
              </p>
            )}
            <section>
              <div className="sec-head">
                <h3>Test-set AUC by model</h3>
                <button className="link" onClick={() => setTable((t) => !t)} aria-pressed={table}>
                  {table ? 'Show chart' : 'Show table'}
                </button>
              </div>
              {table ? (
                <table className="rtable">
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th>AUC-ROC</th>
                      <th>AUC-PR</th>
                      <th>F1</th>
                    </tr>
                  </thead>
                  <tbody>
                    {models.map((m) => (
                      <tr key={m.id}>
                        <td>{m.label}</td>
                        <td>
                          {m.auc_roc.toFixed(3)}
                          {m.auc_roc_std ? ` ± ${m.auc_roc_std.toFixed(3)}` : ''}
                        </td>
                        <td>{m.auc_pr.toFixed(3)}</td>
                        <td>{m.f1.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <DivergingBars
                  caption="Test-set AUC-ROC per model; 0.5 is random"
                  rows={models.map((m) => ({
                    key: m.id,
                    label: m.label,
                    value: m.auc_roc,
                    emphasis: m.id === best?.id,
                    detail: `AUC-PR ${m.auc_pr.toFixed(3)} (random would be ${evaluation.positive_rate.toFixed(2)}), F1 ${m.f1.toFixed(3)}${m.auc_roc_std ? `, ± ${m.auc_roc_std.toFixed(3)} across seeds` : ''}`,
                  }))}
                />
              )}
              <p className="hint">
                {evaluation.limit ? `${evaluation.limit.toLocaleString('en')} of ` : ''}
                {evaluation.instances.toLocaleString('en')} instances, 75/12.5/12.5 split,{' '}
                {evaluation.seeds.length === 1 ? 'one seed (no error bars yet)' : `${evaluation.seeds.length} seeds`}.
              </p>
            </section>
          </>
        )}

        {feats.length > 0 && (
          <section>
            <h3>What predicts a retweet on its own</h3>
            <DivergingBars
              caption="Single-feature AUC; below 0.5 means more of it predicts not retweeting"
              rows={feats.map((f) => ({
                key: f.feature,
                label: FEATURE_LABELS[f.feature] ?? f.feature,
                value: f.auc,
                detail: `average ${f.mean_retweeted.toFixed(2)} for people who retweeted vs ${f.mean_not.toFixed(2)} for those who did not`,
              }))}
            />
            <p className="hint">
              Blue: more of it, more likely to retweet. Red: more of it, <em>less</em> likely.
              {feats[0] && ` Strongest on its own: ${(FEATURE_LABELS[feats[0].feature] ?? feats[0].feature).toLowerCase()}.`}
              {inverse.length > 0 &&
                ` Inverse: ${inverse.map((f) => (FEATURE_LABELS[f.feature] ?? f.feature).toLowerCase()).join(', ')}.`}
            </p>
          </section>
        )}

        <section>
          <h3>What this cannot tell you</h3>
          <ul className="caveats">
            <li>
              <b>Balanced sample.</b> DeepInf kept 25% positives; real retweet rates are far lower, so absolute
              probabilities here are inflated. Rankings (AUC) are what to trust.
            </li>
            <li>
              <b>Stitched network.</b> The galaxy is built from 779k sampled 50-person neighbourhoods, not Weibo’s full
              follower graph. Users with no sampled links are missing from it.
            </li>
            <li>
              <b>Attention is not cause.</b> Edge widths show where the model looked, not who actually changed anyone’s
              mind.
            </li>
            <li>
              <b>Influence or similarity?</b> Friends may act alike because they are alike, not because they sway each
              other. Nothing here separates the two.
            </li>
            <li>
              <b>No timeline.</b> The data records who had acted, not when, so cascades cannot be replayed.
            </li>
          </ul>
        </section>
      </div>
    </div>
  )
}
