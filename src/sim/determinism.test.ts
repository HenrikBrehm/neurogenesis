import { describe, expect, it } from 'vitest'
import { makeConfig } from './config'
import { deserializeWorld, serializeWorld, worldHashHex } from './core/serialization'
import { makeEngine, makeWorld, SimEngine } from './world'

// A modest world that still exercises every code path; determinism is independent of scale.
const CFG = makeConfig({
  worldWidth: 640,
  worldHeight: 420,
  gridCellSize: 60,
  initialPopulation: 90,
  maxPopulation: 260,
  foodMaxCount: 220,
})

// Run in chunks, yielding to the event loop between them so long runs never block the
// vitest reporter (avoids spurious "onTaskUpdate timeout" warnings).
async function runYield(engine: SimEngine, ticks: number): Promise<void> {
  const step = 1000
  for (let t = 0; t < ticks; t += step) {
    engine.run(Math.min(step, ticks - t))
    await new Promise((r) => setTimeout(r, 0))
  }
}

describe('GATE 1 — determinism', () => {
  it('two runs of 10000 ticks produce a bit-identical world hash', async () => {
    const a = makeEngine(0xc0ffeen, CFG)
    const b = makeEngine(0xc0ffeen, CFG)
    const checkpoints = [100, 1000, 5000, 10000]
    let last = 0
    for (const cp of checkpoints) {
      await runYield(a, cp - last)
      await runYield(b, cp - last)
      last = cp
      expect(worldHashHex(a.world)).toBe(worldHashHex(b.world))
    }
  }, 120_000)

  it('save -> load -> continue does not change the resulting hash', async () => {
    const a = makeEngine(0x1234n, CFG)
    await runYield(a, 5000)
    const snapshot = serializeWorld(a.world)
    await runYield(a, 5000)
    const hashA = worldHashHex(a.world)

    const b = new SimEngine(deserializeWorld(snapshot))
    await runYield(b, 5000)
    expect(worldHashHex(b.world)).toBe(hashA)
  }, 120_000)

  it('reproduces the identical world at tick 0 for the same seed + config', () => {
    const direct = makeWorld(0x9999n, CFG)
    const forked = makeWorld(0x9999n, CFG)
    expect(worldHashHex(forked)).toBe(worldHashHex(direct))
  })
})
