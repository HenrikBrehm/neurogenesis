import { describe, expect, it } from 'vitest'
import { makeConfig } from './config'
import { deserializeWorld, serializeWorld } from './core/serialization'
import { BODY_GENE_COUNT } from './creatures/layout'
import type { WorldState } from './types'
import { makeEngine, makeWorld, SimEngine } from './world'

function nonFiniteCount(world: WorldState): number {
  const c = world.creatures
  let bad = 0
  for (let i = 0; i < c.count; i++) {
    if (
      !Number.isFinite(c.posX[i]) ||
      !Number.isFinite(c.posY[i]) ||
      !Number.isFinite(c.energy[i]) ||
      !Number.isFinite(c.headingX[i]) ||
      !Number.isFinite(c.headingY[i])
    ) {
      bad += 1
    }
  }
  const r = world.resources
  for (let i = 0; i < r.count; i++) {
    if (!Number.isFinite(r.posX[i]) || !Number.isFinite(r.amount[i])) bad += 1
  }
  return bad
}

async function runChunked(e: SimEngine, ticks: number): Promise<void> {
  for (let t = 0; t < ticks; t += 500) {
    e.run(Math.min(500, ticks - t))
    await new Promise((r) => setTimeout(r, 0))
  }
}

describe('Phase 5 — adversarial hardening', () => {
  it('saturated brain weights (±max) never produce NaN or crash', async () => {
    const cfg = makeConfig({
      worldWidth: 1000,
      worldHeight: 700,
      initialPopulation: 200,
      maxPopulation: 600,
      foodMaxCount: 400,
      predatorPreyEnabled: true,
    })
    const w = makeWorld(7n, cfg)
    const gp = w.genomePool
    const stride = w.genomeStride
    for (let s = 0; s < w.creatures.count; s++) {
      for (let k = BODY_GENE_COUNT; k < stride; k++) gp[s * stride + k] = k % 2 === 0 ? 8 : -8
    }
    const e = new SimEngine(w)
    await runChunked(e, 1500)
    expect(nonFiniteCount(e.world)).toBe(0)
    expect(e.world.creatures.count).toBeLessThanOrEqual(cfg.maxPopulation)
  }, 60_000)

  it('zero food starves the population to extinction without zombies or crash', async () => {
    const cfg = makeConfig({
      worldWidth: 800,
      worldHeight: 600,
      initialPopulation: 300,
      maxPopulation: 500,
      foodMaxCount: 100,
      foodSpawnRatePerTick: 0,
      predatorPreyEnabled: false,
      corpseEnergyFraction: 0,
    })
    const e = makeEngine(11n, cfg)
    await runChunked(e, 4000)
    expect(nonFiniteCount(e.world)).toBe(0)
    const c = e.world.creatures
    let zombies = 0
    for (let i = 0; i < c.count; i++) if (c.energy[i] <= 0) zombies += 1
    expect(zombies).toBe(0)
    expect(c.count).toBe(0)
  }, 60_000)

  it('5000 creatures never overflow capacity or produce NaN', async () => {
    const cfg = makeConfig({
      worldWidth: 3000,
      worldHeight: 2000,
      gridCellSize: 80,
      initialPopulation: 5000,
      maxPopulation: 5000,
      foodMaxCount: 3000,
      foodSpawnRatePerTick: 20,
      predatorPreyEnabled: true,
    })
    const e = makeEngine(99n, cfg)
    expect(e.world.creatures.count).toBe(5000)
    let overflow = false
    for (let g = 0; g < 4; g++) {
      e.run(150)
      if (e.world.creatures.count > cfg.maxPopulation) overflow = true
      await new Promise((r) => setTimeout(r, 0))
    }
    expect(overflow).toBe(false)
    expect(nonFiniteCount(e.world)).toBe(0)
  }, 120_000)

  it('aggressive predator-prey collapse stays crash- and NaN-free', async () => {
    const cfg = makeConfig({
      worldWidth: 900,
      worldHeight: 600,
      initialPopulation: 600,
      maxPopulation: 1000,
      foodMaxCount: 300,
      foodSpawnRatePerTick: 2,
      predatorPreyEnabled: true,
      carnivoreFraction: 0.5,
      attackEnergyGain: 0.8,
    })
    const e = makeEngine(0xbadn, cfg)
    await runChunked(e, 3000)
    expect(nonFiniteCount(e.world)).toBe(0)
    expect(e.world.creatures.count).toBeLessThanOrEqual(cfg.maxPopulation)
  }, 60_000)

  it('save/load is byte-identical at several mid-run checkpoints', async () => {
    const cfg = makeConfig({
      worldWidth: 700,
      worldHeight: 500,
      initialPopulation: 200,
      maxPopulation: 500,
      foodMaxCount: 300,
      predatorPreyEnabled: true,
    })
    const e = makeEngine(0x77n, cfg)
    for (const cp of [137, 500, 1234]) {
      await runChunked(e, cp - e.world.tick)
      const buf = serializeWorld(e.world)
      const reloaded = deserializeWorld(buf)
      const buf2 = serializeWorld(reloaded)
      expect(new Uint8Array(buf2)).toEqual(new Uint8Array(buf))
    }
  }, 60_000)

  it('extreme config values (tiny world, 1 neuron, huge speed) produce no NaN', async () => {
    const cfg = makeConfig({
      worldWidth: 80,
      worldHeight: 60,
      gridCellSize: 16,
      initialPopulation: 120,
      maxPopulation: 300,
      foodMaxCount: 200,
      foodSpawnRatePerTick: 5,
      hiddenNeurons: 1,
      maxSpeed: 50,
      maxTurnPerTick: 3,
      visionRange: 200,
      predatorPreyEnabled: true,
    })
    const e = makeEngine(33n, cfg)
    await runChunked(e, 1500)
    expect(nonFiniteCount(e.world)).toBe(0)
    const c = e.world.creatures
    for (let i = 0; i < c.count; i++) {
      expect(c.posX[i]).toBeGreaterThanOrEqual(0)
      expect(c.posX[i]).toBeLessThan(cfg.worldWidth)
    }
  }, 60_000)
})
