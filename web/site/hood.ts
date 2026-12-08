// A synthetic 50-person neighbourhood, scored by the real GAT (ONNX) in the browser.
// No real user is involved: the network is authored here, and every node gets the
// average user's profile features (all zeros after standardisation).

import { loadModel, predict, type Prediction } from '../src/whatif'

const S = 50
const FRIENDS = 14 // nodes 1..14; 15..49 are friends of friends
const C = 300
const SVGNS = 'http://www.w3.org/2000/svg'

type Node = { x: number; y: number; friend: boolean }

function build() {
  const nodes: Node[] = [{ x: C, y: C, friend: false }]
  const adj = new Uint8Array(S * S)
  const link = (a: number, b: number) => {
    adj[a * S + b] = 1
    adj[b * S + a] = 1
  }
  const angle = (i: number) => (i / FRIENDS) * Math.PI * 2 - Math.PI / 2 + 0.12 * Math.sin(i * 2.3)
  for (let i = 1; i <= FRIENDS; i++) {
    const r = 150 + 14 * Math.sin(i * 1.7)
    nodes.push({ x: C + r * Math.cos(angle(i)), y: C + r * Math.sin(angle(i)), friend: true })
    link(0, i)
  }
  // One tight circle of friends who all know each other ...
  for (const a of [1, 2, 3, 4]) for (const b of [1, 2, 3, 4]) if (a < b) link(a, b)
  // ... and looser pairs around the rest of the ring.
  for (const [a, b] of [[5, 6], [7, 8], [9, 10], [10, 11], [12, 13], [14, 1]]) link(a, b)
  for (let j = 0; j < S - 1 - FRIENDS; j++) {
    const id = FRIENDS + 1 + j
    const parent = (j % FRIENDS) + 1
    const spread = (Math.floor(j / FRIENDS) - 1) * 0.16
    const th = angle(parent) + spread + 0.05 * Math.sin(j * 3.1)
    const r = 240 + 22 * Math.sin(j * 1.3)
    nodes.push({ x: C + r * Math.cos(th), y: C + r * Math.sin(th), friend: false })
    link(id, parent)
    if (j % 3 === 0) link(id, (parent % FRIENDS) + 1)
    if (j % 4 === 1 && id > FRIENDS + 1) link(id, id - 1)
  }
  return { nodes, adj }
}

const START_ACTIVE = [1, 2, 3, 4, 20, 33]

export class Hood {
  private nodes: Node[]
  private adj: Uint8Array
  private active: boolean[]
  private egoEdges = new Map<number, SVGLineElement>()
  private circles: SVGCircleElement[] = []
  private groups: SVGGElement[] = []
  private base: number | null = null
  private pending = 0
  private features: Float32Array | null = null
  onPrediction: (p: { prob: number; base: number; activeFriends: number } | { error: string }) => void = () => {}

  private svg: SVGSVGElement

  constructor(svg: SVGSVGElement) {
    this.svg = svg
    const { nodes, adj } = build()
    this.nodes = nodes
    this.adj = adj
    this.active = Array.from({ length: S }, (_, i) => START_ACTIVE.includes(i))
    this.render()
  }

  private render() {
    const edges = document.createElementNS(SVGNS, 'g')
    const dots = document.createElementNS(SVGNS, 'g')
    for (let a = 0; a < S; a++)
      for (let b = a + 1; b < S; b++) {
        if (!this.adj[a * S + b]) continue
        const l = document.createElementNS(SVGNS, 'line')
        l.setAttribute('x1', String(this.nodes[a].x))
        l.setAttribute('y1', String(this.nodes[a].y))
        l.setAttribute('x2', String(this.nodes[b].x))
        l.setAttribute('y2', String(this.nodes[b].y))
        l.setAttribute('class', a === 0 ? 'edge ego' : 'edge')
        if (a === 0) {
          l.style.strokeWidth = '2'
          this.egoEdges.set(b, l)
        }
        edges.appendChild(l)
      }
    this.nodes.forEach((n, i) => {
      const g = document.createElementNS(SVGNS, 'g')
      g.setAttribute('class', i === 0 ? 'node ego' : 'node')
      const ring = document.createElementNS(SVGNS, 'circle')
      ring.setAttribute('class', 'ring')
      ring.setAttribute('cx', String(n.x))
      ring.setAttribute('cy', String(n.y))
      // Generous hit area: about 24 CSS px across even on a phone-sized neighbourhood.
      ring.setAttribute('r', i === 0 ? '0' : n.friend ? '30' : '16')
      const c = document.createElementNS(SVGNS, 'circle')
      c.setAttribute('cx', String(n.x))
      c.setAttribute('cy', String(n.y))
      c.setAttribute('r', i === 0 ? '13' : n.friend ? '7' : '4.5')
      g.append(ring, c)
      if (i > 0) {
        g.setAttribute('role', 'button')
        if (n.friend) g.setAttribute('tabindex', '0')
        g.addEventListener('click', () => this.toggle(i))
        g.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            this.toggle(i)
          }
        })
      }
      this.circles.push(c)
      this.groups.push(g)
      dots.appendChild(g)
    })
    const label = document.createElementNS(SVGNS, 'text')
    label.setAttribute('x', String(C))
    label.setAttribute('y', String(C + 22))
    label.setAttribute('dominant-baseline', 'hanging')
    label.setAttribute('text-anchor', 'middle')
    label.textContent = 'will they retweet?'
    this.svg.append(edges, dots, label)
    this.paintNodes()
  }

  private paintNodes() {
    this.nodes.forEach((n, i) => {
      const c = this.circles[i]
      if (i === 0) {
        c.style.fill = '#222222'
        return
      }
      c.style.fill = this.active[i] ? '#ff385c' : n.friend ? '#9a9a9a' : '#d0d0d0'
      const who = n.friend ? `Friend ${i}` : `Friend of a friend ${i - FRIENDS}`
      this.groups[i].setAttribute('aria-pressed', String(this.active[i]))
      this.groups[i].setAttribute('aria-label', `${who}, ${this.active[i] ? 'retweeted' : 'did not retweet'}`)
    })
  }

  get activeFriends() {
    let k = 0
    for (let i = 1; i <= FRIENDS; i++) if (this.active[i]) k++
    return k
  }

  toggle(i: number) {
    this.active[i] = !this.active[i]
    this.paintNodes()
    void this.run()
  }

  reset() {
    this.active = Array.from({ length: S }, (_, i) => START_ACTIVE.includes(i))
    this.paintNodes()
    void this.run()
  }

  async run() {
    const ticket = ++this.pending
    try {
      if (!this.features) {
        const { meta } = await loadModel()
        this.features = new Float32Array(S * (meta.d_node - 2))
      }
      const p = await predict(this.adj, this.active.map(Number), this.features)
      if (ticket !== this.pending) return // a newer click already ran
      if (this.base === null) this.base = p.prob
      this.paintAttention(p)
      this.onPrediction({ prob: p.prob, base: this.base, activeFriends: this.activeFriends })
    } catch (e) {
      this.onPrediction({ error: String(e) })
    }
  }

  private paintAttention(p: Prediction) {
    let maxAtt = 1e-6
    for (let i = 1; i <= FRIENDS; i++) maxAtt = Math.max(maxAtt, p.attention[i])
    for (const [i, l] of this.egoEdges) {
      const w = p.attention[i] / maxAtt
      l.style.strokeWidth = (1 + 9 * w).toFixed(2)
      l.style.strokeOpacity = (0.25 + 0.75 * w).toFixed(2)
    }
    let maxRoll = 1e-6
    for (let i = 1; i < S; i++) maxRoll = Math.max(maxRoll, p.rollout[i])
    for (let i = 1; i < S; i++) {
      const base = this.nodes[i].friend ? 4 : 2.5
      this.circles[i].setAttribute('r', (base + 10 * Math.sqrt(p.rollout[i] / maxRoll)).toFixed(2))
    }
  }
}
