/**
 * evolution/descriptor — the canonical Behavior Descriptor (BD): a fixed-length,
 * normalized [0,1] feature vector characterizing WHAT a creature did over its life
 * (not how fit it was). Both Novelty and MAP-Elites measure diversity in this same
 * space, computed deterministically from serialized creature accumulators (pure
 * arithmetic, no trig). Also provides the diversity + niche-coverage metrics used to
 * prove anti-stagnation (GATE 3) and feed the live charts.
 */

import { SPECIES, type WorldState } from '../types'
import { toroidalDist2 } from '../world/vec'

export const BD_DIM = 6
/** 2 bins per dimension → 2^6 niches. Coarse on purpose, for a meaningful coverage metric. */
export const NICHE_COUNT = 1 << BD_DIM

const FOOD_BD_SCALE = 0.02 // food-per-tick that maps toward a full foraging score

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

/** Write the 6-dim behavior descriptor for creature `slot` into out[o, o+BD_DIM). */
export function writeDescriptor(
  world: WorldState,
  slot: number,
  out: Float64Array,
  o: number,
): void {
  const c = world.creatures
  const cfg = world.config
  const ticks = Math.max(c.age[slot], 1)
  const avgSpeed = cfg.maxSpeed > 0 ? c.bdSumSpeed[slot] / ticks / cfg.maxSpeed : 0
  const avgTurn = c.bdSumTurn[slot] / ticks
  const foodFrac = c.foodEaten[slot] / (ticks * FOOD_BD_SCALE + 1)
  const social = c.bdSocialTicks[slot] / ticks
  const diet = c.species[slot] === SPECIES.Carnivore ? 1 : 0
  const halfDiag =
    Math.sqrt(cfg.worldWidth * cfg.worldWidth + cfg.worldHeight * cfg.worldHeight) * 0.5
  const dist = Math.sqrt(
    toroidalDist2(
      c.bdStartX[slot],
      c.bdStartY[slot],
      c.posX[slot],
      c.posY[slot],
      cfg.worldWidth,
      cfg.worldHeight,
    ),
  )
  const dispersal = halfDiag > 0 ? dist / halfDiag : 0
  out[o] = clamp01(avgSpeed)
  out[o + 1] = clamp01(avgTurn)
  out[o + 2] = clamp01(foodFrac)
  out[o + 3] = clamp01(social)
  out[o + 4] = diet
  out[o + 5] = clamp01(dispersal)
}

/** Discretize a descriptor (at offset o) into a niche index in [0, NICHE_COUNT). */
export function nicheIndexAt(flat: Float64Array, o: number): number {
  let idx = 0
  for (let d = 0; d < BD_DIM; d++) {
    if (flat[o + d] >= 0.5) idx |= 1 << d
  }
  return idx
}

/** Euclidean distance between two descriptors stored in flat arrays. */
export function descriptorDistanceAt(
  a: Float64Array,
  ao: number,
  b: Float64Array,
  bo: number,
): number {
  let s = 0
  for (let d = 0; d < BD_DIM; d++) {
    const diff = a[ao + d] - b[bo + d]
    s += diff * diff
  }
  return Math.sqrt(s)
}

/** Fill flat[0, n*BD_DIM) with the descriptors of the live creature prefix. */
export function computePopulationDescriptors(world: WorldState, flat: Float64Array): number {
  const n = world.creatures.count
  for (let i = 0; i < n; i++) writeDescriptor(world, i, flat, i * BD_DIM)
  return n
}

/** Behavioural diversity = sum of per-dimension variance across the population (the "spread"). */
export function behaviorDiversity(flat: Float64Array, n: number): number {
  if (n <= 1) return 0
  let total = 0
  for (let d = 0; d < BD_DIM; d++) {
    let mean = 0
    for (let i = 0; i < n; i++) mean += flat[i * BD_DIM + d]
    mean /= n
    let v = 0
    for (let i = 0; i < n; i++) {
      const diff = flat[i * BD_DIM + d] - mean
      v += diff * diff
    }
    total += v / n
  }
  return total
}

/** Fraction of behaviour niches that are occupied by the population (MAP-Elites coverage). */
export function nicheCoverage(flat: Float64Array, n: number): number {
  const occupied = new Uint8Array(NICHE_COUNT)
  let count = 0
  for (let i = 0; i < n; i++) {
    const idx = nicheIndexAt(flat, i * BD_DIM)
    if (!occupied[idx]) {
      occupied[idx] = 1
      count += 1
    }
  }
  return count / NICHE_COUNT
}
