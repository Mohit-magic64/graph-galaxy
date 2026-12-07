// Loads the binary files written by scripts/export_web.py into typed arrays.

type ColumnMeta = { name: string; dtype: string; offset: number; length: number }

export type CommunitySummary = {
  community: number
  ego_users: number
  label_rate: number
  mean_degree: number
  pred?: number
}

export type Manifest = {
  points: number
  columns: ColumnMeta[]
  edges: ColumnMeta[]
  max_neighbors: number
  stats: {
    ego_users: number
    graph_users: number
    graph_edges: number
    ego_edges: number
    communities_total: number
    communities_with_100plus_egos: number
    top_communities: CommunitySummary[]
    has_gnn: boolean
  }
}

export type Galaxy = {
  n: number
  manifest: Manifest
  layouts: Record<string, Float32Array> // interleaved x,y, normalised to a shared box
  community: Uint16Array
  degree: Uint32Array
  nInstances: Uint16Array
  labelRate: Float32Array
  activeFrac: Float32Array
  pred: Float32Array | null
  indptr: Uint32Array
  indices: Uint32Array
}

export const WORLD = 1000 // every layout is scaled into [0, WORLD] x [0, WORLD]

const CTORS: Record<string, any> = {
  float32: Float32Array,
  uint16: Uint16Array,
  uint32: Uint32Array,
  int32: Int32Array,
}

function view(buf: ArrayBuffer, c: ColumnMeta) {
  const Ctor = CTORS[c.dtype]
  if (!Ctor) throw new Error(`unsupported dtype ${c.dtype} for ${c.name}`)
  return new Ctor(buf, c.offset, c.length)
}

function normalise(x: Float32Array, y: Float32Array): Float32Array {
  // Robust bounds (0.5th to 99.5th percentile) so a few stray points do not shrink the map.
  const q = (a: Float32Array, p: number) => {
    const s = Float32Array.from(a).sort()
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))]
  }
  const x0 = q(x, 0.005), x1 = q(x, 0.995), y0 = q(y, 0.005), y1 = q(y, 0.995)
  const span = Math.max(x1 - x0, y1 - y0) || 1
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  const out = new Float32Array(x.length * 2)
  for (let i = 0; i < x.length; i++) {
    out[2 * i] = WORLD / 2 + ((x[i] - cx) / span) * WORLD * 0.92
    out[2 * i + 1] = WORLD / 2 - ((y[i] - cy) / span) * WORLD * 0.92
  }
  return out
}

export async function loadGalaxy(base = 'data/'): Promise<Galaxy> {
  const manifest: Manifest = await (await fetch(base + 'manifest.json')).json()
  const [pb, eb] = await Promise.all([
    fetch(base + 'galaxy.bin').then((r) => r.arrayBuffer()),
    fetch(base + 'edges.bin').then((r) => r.arrayBuffer()),
  ])
  const col: Record<string, any> = {}
  for (const c of manifest.columns) col[c.name] = view(pb, c)
  const ecol: Record<string, any> = {}
  for (const c of manifest.edges) ecol[c.name] = view(eb, c)

  const layouts: Record<string, Float32Array> = {
    deepwalk: normalise(col.x_deepwalk, col.y_deepwalk),
  }
  if (col.x_gnn) layouts.gnn = normalise(col.x_gnn, col.y_gnn)

  return {
    n: manifest.points,
    manifest,
    layouts,
    community: col.community,
    degree: col.degree,
    nInstances: col.n_instances,
    labelRate: col.label_rate,
    activeFrac: col.active_frac,
    pred: col.pred ?? null,
    indptr: ecol.indptr,
    indices: ecol.indices,
  }
}

export function neighbours(g: Galaxy, i: number): Uint32Array {
  return g.indices.subarray(g.indptr[i], g.indptr[i + 1])
}
