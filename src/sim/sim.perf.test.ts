import { describe, expect, it } from 'vitest'
import { makeConfig } from './config'
import { makeEngine } from './world'

// GATE 4 (sim side): the simulation must sustain 2000 creatures comfortably under the
// 60 FPS tick budget (16.67 ms) with NO decay over time. Measured, not estimated.
// Excluded from the default `npm test` (timing-sensitive) — run via `npm run test:perf`.
describe('GATE 4 — sim throughput', () => {
  it('sustains ~2000 creatures under the 60 FPS budget with no frame-time decay', () => {
    const cfg = makeConfig({
      worldWidth: 2400,
      worldHeight: 1350,
      gridCellSize: 64,
      initialPopulation: 2000,
      maxPopulation: 2400,
      foodMaxCount: 2200,
      foodSpawnRatePerTick: 16,
      foodEnergy: 26,
      baseMetabolismPerTick: 0.05,
      moveCostPerSpeed: 0.02,
      reproductionThreshold: 120,
      reproductionCost: 60,
      maturityAge: 120,
      visionRange: 64,
      hiddenNeurons: 6,
      predatorPreyEnabled: false,
    })
    const e = makeEngine(0xabcdn, cfg)
    e.run(200) // warm up JIT + reach steady state

    const windows = 10
    const ticksPerWindow = 200
    const msPerTick: number[] = []
    for (let w = 0; w < windows; w++) {
      const t0 = performance.now()
      e.run(ticksPerWindow)
      msPerTick.push((performance.now() - t0) / ticksPerWindow)
    }

    const pop = e.world.creatures.count
    const sorted = [...msPerTick].sort((a, b) => a - b)
    const median = sorted[windows >> 1]
    const firstHalf = msPerTick.slice(0, windows / 2).reduce((s, x) => s + x, 0) / (windows / 2)
    const lastHalf = msPerTick.slice(windows / 2).reduce((s, x) => s + x, 0) / (windows / 2)
    // eslint-disable-next-line no-console
    console.log(
      `[perf] pop≈${pop} ms/tick: median=${median.toFixed(3)} first-half=${firstHalf.toFixed(3)} ` +
        `last-half=${lastHalf.toFixed(3)} (budget 16.67 ms; ${(1000 / median).toFixed(0)} ticks/s headroom)`,
    )

    expect(pop).toBeGreaterThan(1500) // stayed near carrying capacity
    expect(median).toBeLessThan(16.67) // can sustain 60 sim ticks per second
    // No decay: the second half must not be dramatically slower than the first.
    expect(lastHalf).toBeLessThan(firstHalf * 1.5 + 0.5)
  }, 120_000)
})
