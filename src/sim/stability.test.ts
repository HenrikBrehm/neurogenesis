import { describe, expect, it } from 'vitest'
import { makeConfig } from './config'
import { worldHashHex } from './core/serialization'
import type { WorldState } from './types'
import { makeEngine } from './world'

function assertFinite(world: WorldState): void {
  const c = world.creatures
  let bad = 0
  for (let i = 0; i < c.count; i++) {
    if (
      !Number.isFinite(c.posX[i]) ||
      !Number.isFinite(c.posY[i]) ||
      !Number.isFinite(c.energy[i])
    ) {
      bad += 1
    }
  }
  expect(bad).toBe(0)
}

// Herbivore-only foraging world: a clean baseline for "mean fitness rises over generations".
const FORAGE = makeConfig({
  worldWidth: 800,
  worldHeight: 520,
  gridCellSize: 64,
  initialPopulation: 100,
  maxPopulation: 380,
  foodMaxCount: 280,
  foodSpawnRatePerTick: 3,
  foodEnergy: 30,
  initialEnergy: 70,
  maxEnergy: 150,
  baseMetabolismPerTick: 0.08,
  moveCostPerSpeed: 0.03,
  reproductionThreshold: 120,
  reproductionCost: 60,
  maturityAge: 120,
  maxSpeed: 2.5,
  maxTurnPerTick: 0.25,
  visionRange: 70,
  hiddenNeurons: 6,
  predatorPreyEnabled: false,
  mutationRate: 0.15,
  mutationStrength: 0.18,
})

describe('GATE 2 — stability & rising fitness', () => {
  it('evolves rising mean fitness over generations without collapse or NaN', async () => {
    const gens = 40
    const genTicks = 300
    const e = makeEngine(0xbeefn, FORAGE, { generationLengthTicks: genTicks })
    for (let g = 0; g < gens; g++) {
      e.run(genTicks)
      await new Promise((r) => setTimeout(r, 0))
    }
    const h = e.tracker.history

    assertFinite(e.world)
    for (const g of h) {
      expect(g.population).toBeGreaterThan(0)
      expect(g.population).toBeLessThanOrEqual(FORAGE.maxPopulation)
    }
    const withDeaths = h.filter((g) => g.deaths > 5)
    const third = Math.floor(withDeaths.length / 3)
    const mean = (xs: typeof withDeaths): number =>
      xs.reduce((s, g) => s + g.meanFitness, 0) / xs.length
    const earlyF = mean(withDeaths.slice(0, third))
    const lateF = mean(withDeaths.slice(withDeaths.length - third))

    console.log(
      `[forage] earlyMeanFitness=${earlyF.toFixed(2)} lateMeanFitness=${lateF.toFixed(2)}`,
    )
    expect(lateF).toBeGreaterThan(earlyF * 1.1)
  }, 120_000)

  // Predator-prey is the hardest dynamic (classic Lotka-Volterra boom-bust). GATE 2 here
  // requires engine ROBUSTNESS — deterministic, no NaN, bounded memory, no crash — even as
  // a population cycles or collapses to zero and the empty world keeps stepping safely.
  // Corpses recycle energy to soften the bust; full ecological balance across all seeds is
  // emergent, not guaranteed.
  it('predator-prey is deterministic and never crashes or NaNs', async () => {
    const cfg = makeConfig({
      worldWidth: 1200,
      worldHeight: 800,
      gridCellSize: 64,
      initialPopulation: 500,
      maxPopulation: 900,
      foodMaxCount: 1400,
      foodSpawnRatePerTick: 18,
      foodEnergy: 28,
      maturityAge: 90,
      reproductionThreshold: 110,
      reproductionCost: 55,
      hiddenNeurons: 6,
      predatorPreyEnabled: true,
      carnivoreFraction: 0.05,
      attackEnergyGain: 0.5,
      corpseEnergyFraction: 0.5,
    })

    // Determinism of the full predator-prey + corpse pipeline.
    const a = makeEngine(0x5eedn, cfg, { generationLengthTicks: 300 })
    const b = makeEngine(0x5eedn, cfg, { generationLengthTicks: 300 })
    for (let g = 0; g < 18; g++) {
      a.run(300)
      b.run(300)
      expect(a.world.creatures.count).toBeLessThanOrEqual(cfg.maxPopulation)
      expect(a.world.creatures.count).toBeGreaterThanOrEqual(0)
      assertFinite(a.world)
      await new Promise((r) => setTimeout(r, 0))
    }
    expect(worldHashHex(a.world)).toBe(worldHashHex(b.world))
    const last = a.tracker.history[a.tracker.history.length - 1]

    console.log(
      `[predprey] pop=${a.world.creatures.count} herb=${last.herbivores} carn=${last.carnivores}`,
    )
  }, 120_000)
})
