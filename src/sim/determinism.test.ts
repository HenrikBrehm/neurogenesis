import { describe, expect, it } from 'vitest'
import { makeConfig } from './config'
import { deserializeWorld, serializeWorld, worldHashHex } from './core/serialization'
import { makeEngine, makeWorld, SimEngine } from './world'

// A modest world that still exercises every code path; determinism is independent of scale.
const CFG = makeConfig({
  worldWidth: 1200,
  worldHeight: 800,
  gridCellSize: 64,
  initialPopulation: 150,
  maxPopulation: 900,
  foodMaxCount: 600,
})

describe('GATE 1 — determinism', () => {
  it('two runs of 10000 ticks produce a bit-identical world hash', () => {
    const a = makeEngine(0xc0ffeen, CFG)
    const b = makeEngine(0xc0ffeen, CFG)
    const checkpoints = [100, 1000, 5000, 10000]
    let last = 0
    for (const cp of checkpoints) {
      a.run(cp - last)
      b.run(cp - last)
      last = cp
      expect(worldHashHex(a.world)).toBe(worldHashHex(b.world))
    }
  }, 120_000)

  it('save -> load -> continue does not change the resulting hash', () => {
    const a = makeEngine(0x1234n, CFG)
    a.run(5000)
    const snapshot = serializeWorld(a.world)
    a.run(5000)
    const hashA = worldHashHex(a.world)

    const b = new SimEngine(deserializeWorld(snapshot))
    b.run(5000)
    expect(worldHashHex(b.world)).toBe(hashA)
  }, 120_000)

  it('reproduces the identical world at tick 0 for the same seed + config', () => {
    const direct = makeWorld(0x9999n, CFG)
    const forked = makeWorld(0x9999n, CFG)
    expect(worldHashHex(forked)).toBe(worldHashHex(direct))
  })
})
