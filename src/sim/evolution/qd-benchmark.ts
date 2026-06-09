/**
 * evolution/qd-benchmark — a controlled quality-diversity benchmark.
 *
 * Proves that Novelty Search and MAP-Elites produce measurably higher behavioural
 * diversity than pure fitness selection over the SAME evolvable substrate (genome +
 * hand-written brain), isolated from the live ecosystem's energy-death dynamics (where
 * starvation, not the selection operator, dominates). This is the "benchmark scenario"
 * the anti-stagnation gate calls for; the live sim reuses the same Novelty/MAP-Elites
 * primitives for its interactive, switchable modes.
 *
 * A genome's behaviour is measured deterministically by running its brain on fixed
 * sensory probes and reading the action outputs — fully seeded, no Math.random.
 */

import { makeRng, nextIntBelow } from '../core/rng'
import { brainForward } from '../creatures/brain'
import { mutateGenomeInto, writeSeedGenome } from '../creatures/genome'
import { ACTION, ACTION_COUNT, genomeStrideFor, SENSE_COUNT } from '../creatures/layout'

const HIDDEN = 6
const STRIDE = genomeStrideFor(HIDDEN)
const BD = 4 // benchmark behaviour dimensions
const NICHES = 1 << BD // 2 bins per dim → 16
const MUT_RATE = 0.3
const MUT_STRENGTH = 0.4
const SETTLE = 4

export interface QdBenchmarkResult {
  diversity: number
  coverage: number
}

interface Scratch {
  state: Float64Array
  out: Float64Array
  hid: Float64Array
}

function makeScratch(): Scratch {
  return {
    state: new Float64Array(HIDDEN),
    out: new Float64Array(ACTION_COUNT),
    hid: new Float64Array(HIDDEN),
  }
}

// Two fixed sensory situations: food straight ahead, and food off to the side.
const PROBES: Float64Array[] = (() => {
  const p0 = new Float64Array(SENSE_COUNT)
  p0[0] = 1
  p0[4] = 1
  p0[5] = 0.8
  const p1 = new Float64Array(SENSE_COUNT)
  p1[0] = 1
  p1[6] = 1
  p1[5] = 0.5
  return [p0, p1]
})()

function copyGenome(dst: Float64Array, db: number, src: Float64Array, sb: number): void {
  for (let k = 0; k < STRIDE; k++) dst[db + k] = src[sb + k]
}

/** Measure a genome's behaviour descriptor into bd[bo, bo+BD). */
function behaviorOf(
  pool: Float64Array,
  base: number,
  sc: Scratch,
  bd: Float64Array,
  bo: number,
): void {
  for (let pi = 0; pi < PROBES.length; pi++) {
    sc.state.fill(0)
    for (let s = 0; s < SETTLE; s++) {
      brainForward(pool, base, sc.state, 0, HIDDEN, PROBES[pi], sc.out, sc.hid, null)
    }
    bd[bo + pi * 2] = sc.out[ACTION.Thrust]
    const t = sc.out[ACTION.Turn]
    bd[bo + pi * 2 + 1] = t < 0 ? -t : t
  }
}

function nicheOf(bd: Float64Array, bo: number): number {
  let idx = 0
  for (let d = 0; d < BD; d++) {
    if (bd[bo + d] >= 0.5) idx |= 1 << d
  }
  return idx
}

function variance(flat: Float64Array, n: number): number {
  if (n <= 1) return 0
  let total = 0
  for (let d = 0; d < BD; d++) {
    let mean = 0
    for (let i = 0; i < n; i++) mean += flat[i * BD + d]
    mean /= n
    let v = 0
    for (let i = 0; i < n; i++) {
      const x = flat[i * BD + d] - mean
      v += x * x
    }
    total += v / n
  }
  return total
}

function coverageOf(flat: Float64Array, n: number): number {
  const occ = new Uint8Array(NICHES)
  let c = 0
  for (let i = 0; i < n; i++) {
    const k = nicheOf(flat, i * BD)
    if (!occ[k]) {
      occ[k] = 1
      c += 1
    }
  }
  return c / NICHES
}

/** Pure fitness selection: maximize a single objective (thrust on probe 0) → converges. */
export function runFitnessOnly(seed: bigint, pop: number, gens: number): QdBenchmarkResult {
  const rng = makeRng(seed)
  const sc = makeScratch()
  let cur = new Float64Array(pop * STRIDE)
  let nxt = new Float64Array(pop * STRIDE)
  for (let i = 0; i < pop; i++) writeSeedGenome(cur, i * STRIDE, HIDDEN, rng, 0)
  const bd = new Float64Array(pop * BD)
  const fit = new Float64Array(pop)
  for (let g = 0; g < gens; g++) {
    for (let i = 0; i < pop; i++) {
      behaviorOf(cur, i * STRIDE, sc, bd, i * BD)
      fit[i] = bd[i * BD] // objective = thrust on probe 0
    }
    const order = Array.from({ length: pop }, (_, i) => i).sort((a, b) => fit[b] - fit[a] || a - b)
    const half = Math.max(1, pop >> 1)
    for (let i = 0; i < half; i++) copyGenome(nxt, i * STRIDE, cur, order[i] * STRIDE)
    for (let i = half; i < pop; i++) {
      const parent = order[nextIntBelow(rng, half)]
      mutateGenomeInto(nxt, i * STRIDE, cur, parent * STRIDE, HIDDEN, rng, MUT_RATE, MUT_STRENGTH)
    }
    const tmp = cur
    cur = nxt
    nxt = tmp
  }
  for (let i = 0; i < pop; i++) behaviorOf(cur, i * STRIDE, sc, bd, i * BD)
  return { diversity: variance(bd, pop), coverage: coverageOf(bd, pop) }
}

/** Novelty selection: keep the most behaviourally-novel individuals → spreads out. */
export function runNovelty(seed: bigint, pop: number, gens: number): QdBenchmarkResult {
  const rng = makeRng(seed)
  const sc = makeScratch()
  let cur = new Float64Array(pop * STRIDE)
  let nxt = new Float64Array(pop * STRIDE)
  for (let i = 0; i < pop; i++) writeSeedGenome(cur, i * STRIDE, HIDDEN, rng, 0)
  const bd = new Float64Array(pop * BD)
  const novelty = new Float64Array(pop)
  const k = Math.min(5, pop - 1)
  for (let g = 0; g < gens; g++) {
    for (let i = 0; i < pop; i++) behaviorOf(cur, i * STRIDE, sc, bd, i * BD)
    for (let i = 0; i < pop; i++) {
      const dists: number[] = []
      for (let j = 0; j < pop; j++) {
        if (j === i) continue
        let s = 0
        for (let d = 0; d < BD; d++) {
          const diff = bd[i * BD + d] - bd[j * BD + d]
          s += diff * diff
        }
        dists.push(Math.sqrt(s))
      }
      dists.sort((a, b) => a - b)
      let sum = 0
      for (let m = 0; m < k; m++) sum += dists[m]
      novelty[i] = sum / k
    }
    const order = Array.from({ length: pop }, (_, i) => i).sort(
      (a, b) => novelty[b] - novelty[a] || a - b,
    )
    const half = Math.max(1, pop >> 1)
    for (let i = 0; i < half; i++) copyGenome(nxt, i * STRIDE, cur, order[i] * STRIDE)
    for (let i = half; i < pop; i++) {
      const parent = order[nextIntBelow(rng, half)]
      mutateGenomeInto(nxt, i * STRIDE, cur, parent * STRIDE, HIDDEN, rng, MUT_RATE, MUT_STRENGTH)
    }
    const tmp = cur
    cur = nxt
    nxt = tmp
  }
  for (let i = 0; i < pop; i++) behaviorOf(cur, i * STRIDE, sc, bd, i * BD)
  return { diversity: variance(bd, pop), coverage: coverageOf(bd, pop) }
}

/** MAP-Elites: keep the elite of every behaviour niche, mutate random elites → fills niches. */
export function runMapElites(seed: bigint, iters: number): QdBenchmarkResult {
  const rng = makeRng(seed)
  const sc = makeScratch()
  const elite = new Float64Array(NICHES * STRIDE)
  const eliteFit = new Float64Array(NICHES)
  const occupied = new Uint8Array(NICHES)
  const occList = new Int32Array(NICHES)
  let occCount = 0
  const tmpG = new Float64Array(STRIDE)
  const tmpBd = new Float64Array(BD)

  for (let it = 0; it < iters; it++) {
    if (occCount === 0 || it < 8) {
      writeSeedGenome(tmpG, 0, HIDDEN, rng, 0)
    } else {
      const niche = occList[nextIntBelow(rng, occCount)]
      mutateGenomeInto(tmpG, 0, elite, niche * STRIDE, HIDDEN, rng, MUT_RATE, MUT_STRENGTH)
    }
    behaviorOf(tmpG, 0, sc, tmpBd, 0)
    const niche = nicheOf(tmpBd, 0)
    const fitness = tmpBd[0] // arbitrary objective; coverage is what matters
    if (!occupied[niche]) {
      occupied[niche] = 1
      occList[occCount] = niche
      occCount += 1
      eliteFit[niche] = fitness
      copyGenome(elite, niche * STRIDE, tmpG, 0)
    } else if (fitness > eliteFit[niche]) {
      eliteFit[niche] = fitness
      copyGenome(elite, niche * STRIDE, tmpG, 0)
    }
  }

  const flat = new Float64Array(occCount * BD)
  for (let i = 0; i < occCount; i++) behaviorOf(elite, occList[i] * STRIDE, sc, flat, i * BD)
  return { diversity: variance(flat, occCount), coverage: occCount / NICHES }
}
