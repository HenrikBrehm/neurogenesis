import { describe, expect, it } from 'vitest'
import { makeConfig } from './config'
import { makeEngine } from './world'
import type { WorldState } from './types'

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
  worldWidth: 900,
  worldHeight: 600,
  gridCellSize: 64,
  initialPopulation: 100,
  maxPopulation: 480,
  foodMaxCount: 300,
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
  it('evolves rising mean fitness over generations without collapse or NaN', () => {
    const gens = 45
    const genTicks = 300
    const e = makeEngine(0xbeefn, FORAGE, { generationLengthTicks: genTicks })
    e.run(gens * genTicks)
    const h = e.tracker.history
    const summary = h
      .map(
        (g) =>
          `g${g.generationIndex} pop=${g.population} d=${g.deaths} mF=${g.meanFitness.toFixed(1)} life=${g.meanLifespan.toFixed(0)}`,
      )
      .join('\n')

    console.log('\n[forage]\n' + summary)

    assertFinite(e.world)
    for (const g of h) {
      expect(g.population).toBeGreaterThan(0)
      expect(g.population).toBeLessThanOrEqual(FORAGE.maxPopulation)
    }
    const withDeaths = h.filter((g) => g.deaths > 5)
    const third = Math.floor(withDeaths.length / 3)
    const early = withDeaths.slice(0, third)
    const late = withDeaths.slice(withDeaths.length - third)
    const mean = (xs: typeof early) => xs.reduce((s, g) => s + g.meanFitness, 0) / xs.length
    const earlyF = mean(early)
    const lateF = mean(late)

    console.log(
      `[forage] earlyMeanFitness=${earlyF.toFixed(2)} lateMeanFitness=${lateF.toFixed(2)}`,
    )
    expect(lateF).toBeGreaterThan(earlyF * 1.1)
  }, 120_000)

  // With predators enabled the ecosystem can boom-bust to extinction (classic
  // Lotka-Volterra collapse). What GATE 2 requires here is engine ROBUSTNESS: no NaN,
  // no crash, bounded memory — even as a population collapses to zero and the empty
  // world keeps stepping safely. Sustainable predator-prey BALANCE (corpses, attack
  // cooldown, predator metabolism, learned evasion) is hardened in Phase 5.
  it('predator-prey world never crashes or NaNs, even through collapse', () => {
    const cfg = makeConfig({
      worldWidth: 1000,
      worldHeight: 700,
      gridCellSize: 64,
      initialPopulation: 300,
      maxPopulation: 1200,
      foodMaxCount: 800,
      foodSpawnRatePerTick: 6,
      hiddenNeurons: 6,
      predatorPreyEnabled: true,
      carnivoreFraction: 0.12,
    })
    const e = makeEngine(0x5eedn, cfg, { generationLengthTicks: 300 })
    for (let g = 0; g < 40; g++) {
      e.run(300)
      expect(e.world.creatures.count).toBeLessThanOrEqual(cfg.maxPopulation)
      expect(e.world.creatures.count).toBeGreaterThanOrEqual(0)
      assertFinite(e.world)
    }
    const last = e.tracker.history[e.tracker.history.length - 1]

    console.log(
      `[predprey] final pop=${e.world.creatures.count} herb=${last.herbivores} carn=${last.carnivores}`,
    )
  }, 120_000)
})
