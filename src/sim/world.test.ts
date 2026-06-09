import { describe, expect, it } from 'vitest'
import { makeConfig } from './config'
import { makeEngine } from './world'

describe('world engine', () => {
  it('spawns the configured initial population', () => {
    const e = makeEngine(1n, makeConfig({ initialPopulation: 100, maxPopulation: 500 }))
    expect(e.world.creatures.count).toBe(100)
  })

  it('runs thousands of ticks without NaN, out-of-bounds, or crash', () => {
    const cfg = makeConfig({
      worldWidth: 1000,
      worldHeight: 700,
      gridCellSize: 64,
      initialPopulation: 200,
      maxPopulation: 800,
      foodMaxCount: 500,
    })
    const e = makeEngine(7n, cfg)
    e.run(3000)
    const c = e.world.creatures
    for (let i = 0; i < c.count; i++) {
      expect(Number.isFinite(c.posX[i])).toBe(true)
      expect(Number.isFinite(c.posY[i])).toBe(true)
      expect(Number.isFinite(c.energy[i])).toBe(true)
      expect(c.posX[i]).toBeGreaterThanOrEqual(0)
      expect(c.posX[i]).toBeLessThan(cfg.worldWidth)
      expect(c.posY[i]).toBeGreaterThanOrEqual(0)
      expect(c.posY[i]).toBeLessThan(cfg.worldHeight)
    }
    expect(e.world.tick).toBe(3000)
  }, 60_000)

  it('keeps the live prefix densely packed (all alive)', () => {
    const e = makeEngine(3n, makeConfig({ initialPopulation: 120, maxPopulation: 600 }))
    e.run(500)
    const c = e.world.creatures
    for (let i = 0; i < c.count; i++) expect(c.alive[i]).toBe(1)
  }, 30_000)
})
