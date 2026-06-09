import { describe, expect, it } from 'vitest'
import { makeConfig } from './config'
import {
  behaviorDiversity,
  computePopulationDescriptors,
  nicheCoverage,
} from './evolution/descriptor'
import { runFitnessOnly, runMapElites, runNovelty } from './evolution/qd-benchmark'
import { EVOLUTION_MODE, type EvolutionMode } from './types'
import { makeEngine } from './world'

describe('GATE 3 — anti-stagnation', () => {
  it('Novelty and MAP-Elites achieve higher behavioural diversity than pure fitness selection', () => {
    const seed = 0x9e3779b1n
    const pop = 80
    const gens = 80
    const fitness = runFitnessOnly(seed, pop, gens)
    const novelty = runNovelty(seed, pop, gens)
    const mapelites = runMapElites(seed, pop * gens) // equal evaluation budget

    console.log(
      `\n[QD benchmark]` +
        `\n  fitness    diversity=${fitness.diversity.toFixed(4)} coverage=${fitness.coverage.toFixed(3)}` +
        `\n  novelty    diversity=${novelty.diversity.toFixed(4)} coverage=${novelty.coverage.toFixed(3)}` +
        `\n  mapelites  diversity=${mapelites.diversity.toFixed(4)} coverage=${mapelites.coverage.toFixed(3)}`,
    )
    // MAP-Elites fills far more behaviour niches than fitness-only converges onto.
    expect(mapelites.coverage).toBeGreaterThan(fitness.coverage * 1.5)
    // Both QD strategies retain more behavioural spread than pure fitness selection.
    expect(novelty.diversity).toBeGreaterThan(fitness.diversity * 1.25)
    expect(mapelites.diversity).toBeGreaterThan(fitness.diversity * 1.25)
  })

  it('the live sim exposes all three switchable modes and reports diversity per mode', async () => {
    const run = async (mode: EvolutionMode): Promise<{ diversity: number; coverage: number }> => {
      const cfg = makeConfig({
        worldWidth: 800,
        worldHeight: 560,
        gridCellSize: 64,
        initialPopulation: 110,
        maxPopulation: 320,
        foodMaxCount: 280,
        foodSpawnRatePerTick: 7,
        baseMetabolismPerTick: 0.05,
        moveCostPerSpeed: 0.02,
        reproductionThreshold: 110,
        reproductionCost: 55,
        maturityAge: 70,
        visionRange: 70,
        hiddenNeurons: 6,
        predatorPreyEnabled: false,
        mutationRate: 0.2,
        mutationStrength: 0.22,
        evolutionMode: mode,
      })
      const e = makeEngine(0xd00dn, cfg, { generationLengthTicks: 300 })
      for (let t = 0; t < 2500; t += 500) {
        e.run(500)
        await new Promise((r) => setTimeout(r, 0))
      }
      const n = e.world.creatures.count
      const bd = new Float64Array(n * 6)
      computePopulationDescriptors(e.world, bd)
      return { diversity: behaviorDiversity(bd, n), coverage: nicheCoverage(bd, n) }
    }
    const natural = await run(EVOLUTION_MODE.Natural)
    const novelty = await run(EVOLUTION_MODE.Novelty)
    const mapelites = await run(EVOLUTION_MODE.MapElites)

    console.log(
      `\n[live sim] natural div=${natural.diversity.toFixed(4)} cov=${natural.coverage.toFixed(3)}` +
        ` | novelty div=${novelty.diversity.toFixed(4)} cov=${novelty.coverage.toFixed(3)}` +
        ` | mapelites div=${mapelites.diversity.toFixed(4)} cov=${mapelites.coverage.toFixed(3)}`,
    )
    for (const r of [natural, novelty, mapelites]) {
      expect(Number.isFinite(r.diversity)).toBe(true)
      expect(r.coverage).toBeGreaterThan(0)
    }
  }, 60_000)
})
