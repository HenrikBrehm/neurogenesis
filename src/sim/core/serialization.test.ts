import { describe, expect, it } from 'vitest'
import { makeConfig } from '../config'
import { makeEngine } from '../world'
import {
  deserializeSeedShare,
  deserializeWorld,
  serializeSeedShare,
  serializeWorld,
  SnapshotError,
  worldHashHex,
} from './serialization'

const CFG = makeConfig({
  worldWidth: 800,
  worldHeight: 600,
  gridCellSize: 64,
  initialPopulation: 80,
  maxPopulation: 400,
  foodMaxCount: 300,
})

describe('serialization', () => {
  it('serialize -> deserialize -> serialize is byte-identical', () => {
    const e = makeEngine(5n, CFG)
    e.run(300)
    const buf1 = serializeWorld(e.world)
    const w2 = deserializeWorld(buf1)
    const buf2 = serializeWorld(w2)
    expect(new Uint8Array(buf2)).toEqual(new Uint8Array(buf1))
    expect(worldHashHex(w2)).toBe(worldHashHex(e.world))
  })

  it('preserves tick, nextId and counts across a round-trip', () => {
    const e = makeEngine(13n, CFG)
    e.run(250)
    const w2 = deserializeWorld(serializeWorld(e.world))
    expect(w2.tick).toBe(e.world.tick)
    expect(w2.nextId).toBe(e.world.nextId)
    expect(w2.creatures.count).toBe(e.world.creatures.count)
    expect(w2.resources.count).toBe(e.world.resources.count)
    expect(w2.seed).toBe(e.world.seed)
  })

  it('rejects a buffer with a bad magic number', () => {
    const bad = new ArrayBuffer(64)
    new DataView(bad).setUint32(0, 0xdeadbeef, true)
    expect(() => deserializeWorld(bad)).toThrow(SnapshotError)
  })

  it('reconstructs an identical fresh world from a compact seed share', () => {
    const bytes = serializeSeedShare({ seed: 0xabcdn, config: CFG })
    const decoded = deserializeSeedShare(bytes)
    const fromShare = makeEngine(decoded.seed, decoded.config)
    const direct = makeEngine(0xabcdn, CFG)
    expect(worldHashHex(fromShare.world)).toBe(worldHashHex(direct.world))
    expect(bytes.byteLength).toBeLessThan(300)
  })
})
