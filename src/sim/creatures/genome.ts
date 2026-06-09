/**
 * creatures/genome — the heritable unit: body genes + neural weights, packed into a
 * shared Float64 pool block per creature. All genetic operators draw exclusively from a
 * passed-in seeded Rng (no Math.random) and write in place into pool blocks, so
 * reproduction allocates nothing on the hot path and is bit-deterministic.
 */

import { nextBool, nextFloat01, nextFloatRange, nextGaussian, type Rng } from '../core/rng'
import { SPECIES } from '../types'
import { BODY, BODY_GENE_COUNT, genomeStrideFor, weightCount } from './layout'

const WEIGHT_CLAMP = 8

function clampBodyGenes(pool: Float64Array, base: number): void {
  const clamp = (i: number, lo: number, hi: number): void => {
    const v = pool[base + i]
    pool[base + i] = v < lo ? lo : v > hi ? hi : v
  }
  clamp(BODY.Diet, 0, 1)
  clamp(BODY.MaxSpeed, 0.2, 1.2)
  clamp(BODY.TurnRate, 0.2, 1.2)
  clamp(BODY.Size, 0.5, 1.6)
  clamp(BODY.Vision, 0.4, 1.2)
  clamp(BODY.Hue, 0, 1)
}

/** Write a fresh random genome into pool[base, base + genomeStride). */
export function writeSeedGenome(
  pool: Float64Array,
  base: number,
  hidden: number,
  rng: Rng,
  carnivoreFraction: number,
): void {
  const carnivore = nextBool(rng, carnivoreFraction)
  pool[base + BODY.Diet] = carnivore ? nextFloatRange(rng, 0.5, 1) : nextFloatRange(rng, 0, 0.5)
  pool[base + BODY.MaxSpeed] = nextFloatRange(rng, 0.6, 1)
  pool[base + BODY.TurnRate] = nextFloatRange(rng, 0.5, 1)
  pool[base + BODY.Size] = nextFloatRange(rng, 0.8, 1.2)
  pool[base + BODY.Vision] = nextFloatRange(rng, 0.6, 1)
  pool[base + BODY.Hue] = nextFloat01(rng)
  const wStart = base + BODY_GENE_COUNT
  const wc = weightCount(hidden)
  for (let k = 0; k < wc; k++) pool[wStart + k] = nextGaussian(rng, 0, 0.6)
}

/** Copy src genome block to dst then mutate it (Gaussian perturbation gated by `rate`). */
export function mutateGenomeInto(
  dst: Float64Array,
  dstBase: number,
  src: Float64Array,
  srcBase: number,
  hidden: number,
  rng: Rng,
  rate: number,
  strength: number,
): void {
  const stride = genomeStrideFor(hidden)
  for (let k = 0; k < stride; k++) dst[dstBase + k] = src[srcBase + k]

  for (let b = 0; b < BODY_GENE_COUNT; b++) {
    if (nextFloat01(rng) < rate) dst[dstBase + b] += nextGaussian(rng, 0, strength * 0.5)
  }
  clampBodyGenes(dst, dstBase)

  const wStart = dstBase + BODY_GENE_COUNT
  const wc = weightCount(hidden)
  for (let k = 0; k < wc; k++) {
    if (nextFloat01(rng) < rate) {
      let v = dst[wStart + k] + nextGaussian(rng, 0, strength)
      if (v < -WEIGHT_CLAMP) v = -WEIGHT_CLAMP
      else if (v > WEIGHT_CLAMP) v = WEIGHT_CLAMP
      dst[wStart + k] = v
    }
  }
}

/** Decode the diet gene into a Species value. */
export function dietSpecies(pool: Float64Array, base: number): number {
  return pool[base + BODY.Diet] >= 0.5 ? SPECIES.Carnivore : SPECIES.Herbivore
}

/** Read a single body gene. */
export function bodyGene(pool: Float64Array, base: number, gene: number): number {
  return pool[base + gene]
}
