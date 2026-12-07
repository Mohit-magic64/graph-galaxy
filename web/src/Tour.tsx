import { useEffect, useLayoutEffect, useRef, useState } from 'react'

type Step = { target?: string; title: string; body: string }

export const TOUR_KEY = 'graph-galaxy:tour-seen'

export function tourSteps(users: string, hasGnn: boolean, hasPeople: boolean): Step[] {
  return [
    {
      title: 'Welcome to graph-galaxy',
      body: `Every star is one of ${users} Weibo users. The question behind all of it: when friends retweet something, will this person retweet it too?`,
    },
    {
      target: 'layout',
      title: 'Two ways to place people',
      body: hasGnn
        ? 'Network position puts people near those they are connected to. GNN embedding puts them near people the model treats as similar. Switch between them and watch the stars move.'
        : 'Network position puts people near those they are connected to. The GNN layout appears once a trained model is exported.',
    },
    {
      target: 'color',
      title: 'Colour by what you want to see',
      body: 'Communities, how often people actually retweeted, the model’s prediction, how many friends had already retweeted, or how connected they are.',
    },
    {
      target: 'legend',
      title: 'Communities',
      body: 'Groups found in the friendship network. Click one to isolate it and see where its members sit; Esc clears.',
    },
    {
      target: 'map',
      title: 'Zoom in on a person',
      body: hasPeople
        ? 'Click any star. You see their real 50-person neighbourhood, who had already retweeted, and which friends the model paid attention to. Press “What if?” to switch friends on and off and watch the prediction change.'
        : 'Click any star to see their friends in the galaxy.',
    },
    {
      target: 'results',
      title: 'How good is it, really?',
      body: 'How the model compares with simple baselines, what predicts a retweet on its own, and what this data cannot tell you.',
    },
  ]
}

export default function Tour({ steps, onClose }: { steps: Step[]; onClose: () => void }) {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const step = steps[i]

  useLayoutEffect(() => {
    const el = step.target ? document.querySelector(`[data-tour="${step.target}"]`) : null
    setRect(el ? el.getBoundingClientRect() : null)
  }, [step])

  useEffect(() => {
    card.current?.focus()
  }, [i])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI((k) => Math.min(steps.length - 1, k + 1))
      if (e.key === 'ArrowLeft') setI((k) => Math.max(0, k - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, steps.length])

  const pad = 8
  const hole = rect && {
    left: rect.left - pad,
    top: rect.top - pad,
    width: rect.width + 2 * pad,
    height: rect.height + 2 * pad,
  }
  // Card beside the highlighted element: right of it if there is room, otherwise below; centred with no target.
  const W = 320
  let cardStyle: React.CSSProperties = { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
  if (hole) {
    const roomRight = window.innerWidth - (hole.left + hole.width) > W + 24
    cardStyle = roomRight
      ? { left: hole.left + hole.width + 16, top: Math.max(16, Math.min(hole.top, window.innerHeight - 260)) }
      : { left: Math.max(16, Math.min(hole.left, window.innerWidth - W - 16)), top: Math.min(hole.top + hole.height + 16, window.innerHeight - 240) }
  }
  const last = i === steps.length - 1

  return (
    <div className="tour" role="presentation">
      {hole ? <div className="tour-hole" style={hole} /> : <div className="tour-dim" />}
      <div
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
        ref={card}
        style={{ ...cardStyle, width: W }}
      >
        <small className="tour-count">
          {i + 1} of {steps.length}
        </small>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-body">{step.body}</p>
        <div className="tour-actions">
          <button className="link" onClick={onClose}>
            Skip tour
          </button>
          <span>
            {i > 0 && (
              <button className="chip" onClick={() => setI(i - 1)}>
                Back
              </button>
            )}
            <button className="chip on" onClick={() => (last ? onClose() : setI(i + 1))}>
              {last ? 'Start exploring' : 'Next'}
            </button>
          </span>
        </div>
      </div>
    </div>
  )
}
