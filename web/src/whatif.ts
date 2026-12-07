// In-browser what-if inference: rebuild the model's inputs for an edited ego network and
// run the exported GAT (data/model.onnx) with onnxruntime-web.

import * as ort from 'onnxruntime-web/wasm' // CPU-only build, no WebGPU
// Let Vite serve (dev) or emit (build) the runtime files straight from the package.
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'

export type ModelMeta = {
  d_node: number
  hand_features: string[]
  hand_mean: number[]
  hand_std: number[]
  test_metrics?: Record<string, number>
  cases: { adj: number[]; act: number[]; node_features: number[][]; hand_raw: number[]; prob: number; attention: number[] }[]
}

export type Prediction = { prob: number; attention: Float32Array; rollout: Float32Array }

const S = 50

/** Port of graph_galaxy.weibo.hand_features for one network. Ego = node 0, act[0] must be 0. */
export function handFeatures(adj: Uint8Array, act: ArrayLike<number>): number[] {
  const A = (i: number, j: number) => adj[i * S + j] !== 0
  const nbr = Array.from({ length: S }, (_, j) => j !== 0 && A(0, j))
  const a = Array.from({ length: S }, (_, j) => act[j] !== 0)
  const deg = nbr.filter(Boolean).length
  const actNbr = nbr.map((n, j) => n && a[j])
  const nActNbr = actNbr.filter(Boolean).length
  let nAct = 0
  for (let j = 1; j < S; j++) if (a[j]) nAct++
  let nAct2 = 0
  for (let j = 1; j < S; j++) {
    if (nbr[j] || !a[j]) continue
    for (let k = 0; k < S; k++)
      if (A(0, k) && A(k, j)) {
        nAct2++
        break
      }
  }
  // Connected components among active friends (structural diversity).
  const seen = new Array(S).fill(false)
  let comps = 0
  for (let v = 0; v < S; v++) {
    if (!actNbr[v] || seen[v]) continue
    comps++
    const stack = [v]
    seen[v] = true
    while (stack.length) {
      const u = stack.pop()!
      for (let w = 0; w < S; w++)
        if (actNbr[w] && !seen[w] && A(u, w)) {
          seen[w] = true
          stack.push(w)
        }
    }
  }
  let edges = 0
  for (let i = 0; i < S; i++) for (let j = i + 1; j < S; j++) if (actNbr[i] && actNbr[j] && A(i, j)) edges++
  const k = nActNbr
  const dens = k > 1 ? edges / Math.max((k * (k - 1)) / 2, 1) : 0
  return [deg, nActNbr, nActNbr / Math.max(deg, 1), nAct, nAct / (S - 1), nAct2, comps, dens]
}

let ready: Promise<{ session: ort.InferenceSession; meta: ModelMeta }> | null = null

export function loadModel(base = import.meta.env.BASE_URL + 'data/') {
  ready ??= (async () => {
    ort.env.wasm.wasmPaths = { wasm: ortWasm, mjs: ortMjs }
    ort.env.wasm.numThreads = 1 // threads need cross-origin isolation; one is plenty for 50 nodes
    const [session, meta] = await Promise.all([
      ort.InferenceSession.create(base + 'model.onnx', { executionProviders: ['wasm'] }),
      fetch(base + 'model.json').then((r) => r.json() as Promise<ModelMeta>),
    ])
    return { session, meta }
  })()
  return ready
}

export async function hasModel(base = import.meta.env.BASE_URL + 'data/') {
  const r = await fetch(base + 'model.json', { method: 'HEAD' })
  return r.ok && (r.headers.get('content-type') ?? '').includes('json')
}

/** nodeFeatures: [S * D] standardised vertex features, as stored in the person shards. */
export async function predict(adj: Uint8Array, act: ArrayLike<number>, nodeFeatures: Float32Array): Promise<Prediction> {
  const { session, meta } = await loadModel()
  const D = meta.d_node - 2
  const x = new Float32Array(S * meta.d_node)
  for (let i = 0; i < S; i++) {
    x[i * meta.d_node] = i === 0 ? 0 : act[i] ? 1 : 0 // the person's own action is the label: always 0
    x[i * meta.d_node + 1] = i === 0 ? 1 : 0
    for (let f = 0; f < D; f++) x[i * meta.d_node + 2 + f] = nodeFeatures[i * D + f]
  }
  const actFixed = Array.from({ length: S }, (_, i) => (i === 0 ? 0 : act[i] ? 1 : 0))
  const raw = handFeatures(adj, actFixed)
  const hand = Float32Array.from(raw, (v, i) => (v - meta.hand_mean[i]) / meta.hand_std[i])
  const out = await session.run({
    x_node: new ort.Tensor('float32', x, [1, S, meta.d_node]),
    adj: new ort.Tensor('float32', Float32Array.from(adj), [1, S, S]),
    hand: new ort.Tensor('float32', hand, [1, hand.length]),
  })
  return {
    prob: (out.prob.data as Float32Array)[0],
    attention: out.attention.data as Float32Array,
    rollout: out.rollout.data as Float32Array,
  }
}

/** Checks the TS feature port and the ONNX model against Python's reference cases. */
export async function parityCheck() {
  const { meta } = await loadModel()
  const rows = []
  for (const c of meta.cases) {
    const adj = Uint8Array.from(c.adj)
    const feats = Float32Array.from(c.node_features.flat())
    const hand = handFeatures(adj, c.act)
    const p = await predict(adj, c.act, feats)
    rows.push({
      handMaxDiff: Math.max(...hand.map((v, i) => Math.abs(v - c.hand_raw[i]))),
      probDiff: Math.abs(p.prob - c.prob),
      attnMaxDiff: Math.max(...Array.from(p.attention, (v, i) => Math.abs(v - c.attention[i]))),
    })
  }
  return rows
}
