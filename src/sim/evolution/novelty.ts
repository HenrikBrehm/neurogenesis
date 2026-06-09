/**
 * evolution/novelty — Novelty Search parent selection.
 *
 * Reproduction is biased toward creatures whose behaviour is RARE in the current
 * population (sparsely occupied niches), rather than toward the fittest. Operating on
 * the current population's descriptors (no persistent archive) keeps it deterministic
 * and save/load-safe. This actively counters convergence, maintaining behavioural
 * diversity — the anti-stagnation USP.
 */

import { nextFloat01, type Rng } from '../core/rng'

/**
 * Pick a parent slot in [0, n) with probability ∝ 1 / (1 + nicheCount[niche]), so
 * creatures in rare behaviour niches are favoured. `niches[i]` is the niche of slot i;
 * `nicheCounts[k]` is the number of live creatures in niche k.
 */
export function selectNoveltyParent(
  n: number,
  niches: Int32Array,
  nicheCounts: Int32Array,
  rng: Rng,
): number {
  let total = 0
  for (let i = 0; i < n; i++) total += 1 / (1 + nicheCounts[niches[i]])
  let r = nextFloat01(rng) * total
  for (let i = 0; i < n; i++) {
    r -= 1 / (1 + nicheCounts[niches[i]])
    if (r <= 0) return i
  }
  return n - 1
}
