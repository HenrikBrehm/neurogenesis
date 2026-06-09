/**
 * evolution/mapelites — MAP-Elites: a persistent archive holding the best genome found
 * for each behaviour niche.
 *
 * The behaviour space is discretized into niches; the archive keeps, per niche, the
 * highest-fitness genome ever seen there — even after that niche dies out in the live
 * population. In MAP-Elites mode reproduction mutates a genome drawn from a random
 * occupied archive niche, continually RE-INJECTING the full discovered behaviour range
 * back into the world. This keeps coverage high and fights convergence — the
 * anti-stagnation USP, measured by niche coverage.
 *
 * The archive is deterministic (fed events from the deterministic sim in slot order) and
 * lives in the engine. It is intentionally not part of the world hash; a mid-run snapshot
 * in MAP-Elites mode rebuilds it from the continuing population (documented limitation —
 * the default Natural mode is fully snapshot-deterministic).
 */

import { nextIntBelow, type Rng } from '../core/rng'
import { NICHE_COUNT } from './descriptor'

export interface MapElitesArchive {
  readonly stride: number
  readonly eliteGenome: Float64Array // NICHE_COUNT * stride
  readonly eliteFitness: Float64Array // NICHE_COUNT
  readonly occupied: Uint8Array // NICHE_COUNT
  readonly occupiedList: Int32Array // NICHE_COUNT
  occupiedCount: number
}

export function makeMapElitesArchive(stride: number): MapElitesArchive {
  return {
    stride,
    eliteGenome: new Float64Array(NICHE_COUNT * stride),
    eliteFitness: new Float64Array(NICHE_COUNT),
    occupied: new Uint8Array(NICHE_COUNT),
    occupiedList: new Int32Array(NICHE_COUNT),
    occupiedCount: 0,
  }
}

/** Offer a candidate genome for `niche`; it becomes the elite if the niche is empty or it is fitter. */
export function archiveConsider(
  archive: MapElitesArchive,
  niche: number,
  fitness: number,
  srcPool: Float64Array,
  srcBase: number,
): void {
  const stride = archive.stride
  if (!archive.occupied[niche]) {
    archive.occupied[niche] = 1
    archive.occupiedList[archive.occupiedCount] = niche
    archive.occupiedCount += 1
    archive.eliteFitness[niche] = fitness
    const dst = niche * stride
    for (let k = 0; k < stride; k++) archive.eliteGenome[dst + k] = srcPool[srcBase + k]
  } else if (fitness > archive.eliteFitness[niche]) {
    archive.eliteFitness[niche] = fitness
    const dst = niche * stride
    for (let k = 0; k < stride; k++) archive.eliteGenome[dst + k] = srcPool[srcBase + k]
  }
}

/** Pick a random occupied niche; returns its index (base in eliteGenome = niche*stride), or -1 if empty. */
export function selectArchiveNiche(archive: MapElitesArchive, rng: Rng): number {
  if (archive.occupiedCount <= 0) return -1
  return archive.occupiedList[nextIntBelow(rng, archive.occupiedCount)]
}
