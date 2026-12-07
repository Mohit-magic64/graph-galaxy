// Loads one person's ego networks from the shards written by scripts/export_people.py.

import type { Manifest } from './data'

export type PeopleMeta = {
  shard_users: number
  shards: number
  records: number
  ego_size: number
  record_bytes: number
  fields: Record<string, { offset: number; bytes: number }>
  scale: number
  d_feat?: number
  users_with_records?: number
  sampled?: boolean
}

export type EgoNet = {
  n: number
  edges: [number, number][] // i < j, node 0 is the person
  active: boolean[]
  community: number[] // 65535 = none
  point: number[] // galaxy point index, -1 if not an ego user
  attention: number[] // last-layer attention from the person, sums to 1 (incl. self)
  rollout: number[] // attention through both layers, sums to 1
  prob: number
  label: number
  adj: Uint8Array // [50 * 50] 0/1, for what-if inference
  features: Float32Array | null // [50 * d_feat] standardised node features, null in older exports
}

let indexPromise: Promise<Uint32Array> | null = null
const shardCache = new Map<number, Promise<ArrayBuffer>>()

export function hasPeople(m: Manifest): boolean {
  return !!(m as Manifest & { people?: PeopleMeta }).people
}

function meta(m: Manifest): PeopleMeta {
  return (m as Manifest & { people: PeopleMeta }).people
}

// IEEE 754 half precision -> float. Float16Array is not available in every browser yet.
function half(h: number) {
  const s = h & 0x8000 ? -1 : 1
  const e = (h >> 10) & 0x1f
  const f = h & 0x3ff
  if (e === 0) return s * Math.pow(2, -14) * (f / 1024)
  if (e === 31) return f ? NaN : s * Infinity
  return s * Math.pow(2, e - 15) * (1 + f / 1024)
}

function bit(bytes: Uint8Array, i: number) {
  return (bytes[i >> 3] >> (i & 7)) & 1
}

export async function loadEgoNets(m: Manifest, point: number, base = 'data/people/'): Promise<EgoNet[]> {
  const pm = meta(m)
  indexPromise ??= fetch(base + 'index.bin').then(async (r) => new Uint32Array(await r.arrayBuffer()))
  const index = await indexPromise
  if (index[point] === index[point + 1]) return [] // not in this build's sample
  const k = Math.floor(point / pm.shard_users)
  if (!shardCache.has(k)) shardCache.set(k, fetch(`${base}shard_${k}.bin`).then((r) => r.arrayBuffer()))
  const buf = await shardCache.get(k)!
  const shardStart = index[k * pm.shard_users]
  const S = pm.ego_size
  const F = pm.fields
  const out: EgoNet[] = []
  for (let r = index[point]; r < index[point + 1]; r++) {
    const base0 = (r - shardStart) * pm.record_bytes
    const u8 = (f: string) => new Uint8Array(buf, base0 + F[f].offset, F[f].bytes)
    const dv = new DataView(buf, base0, pm.record_bytes)
    const adj = u8('adj')
    const act = u8('act')
    const edges: [number, number][] = []
    const full = new Uint8Array(S * S)
    for (let i = 0; i < S; i++)
      for (let j = 0; j < S; j++)
        if (bit(adj, i * S + j)) {
          full[i * S + j] = 1
          if (i < j) edges.push([i, j])
        }
    let features: Float32Array | null = null
    if (F.vf && pm.d_feat) {
      features = new Float32Array(S * pm.d_feat)
      for (let q = 0; q < features.length; q++) features[q] = half(dv.getUint16(F.vf.offset + 2 * q, true))
    }
    const arr = (f: string, size: number, get: (o: number) => number) =>
      Array.from({ length: S }, (_, i) => get(F[f].offset + i * size))
    out.push({
      n: S,
      edges,
      active: Array.from({ length: S }, (_, i) => bit(act, i) === 1),
      community: arr('comm', 2, (o) => dv.getUint16(o, true)),
      point: arr('pidx', 4, (o) => dv.getInt32(o, true)),
      attention: arr('att', 2, (o) => dv.getUint16(o, true) / pm.scale),
      rollout: arr('roll', 2, (o) => dv.getUint16(o, true) / pm.scale),
      prob: dv.getFloat32(F.prob.offset, true),
      label: dv.getUint8(F.label.offset),
      adj: full,
      features,
    })
  }
  return out
}
