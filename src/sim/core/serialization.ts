/**
 * core/serialization — the single definition of "what the world is".
 *
 * Canonical, byte-exact (de)serialization of the entire WorldState into one ArrayBuffer,
 * a deterministic 64-bit world hash over those bytes, and a compact (seed + config)
 * share form. The canonical field order is the determinism contract: downstream modules
 * APPEND fields and bump SNAPSHOT_VERSION, never insert.
 *
 * v2 adds creature lifetime-stat fields and the genome/brain-state pools (strided,
 * one block per creature; only the live [0, count) prefix is serialized).
 */

import { brainStrideFor, genomeStrideFor } from '../creatures/layout'
import {
  type EntitySoA,
  type EvolutionMode,
  type ResourceSoA,
  type SimConfig,
  type WorldState,
} from '../types'
import { hash64Hex } from './hash'
import { makeRng, readRngState, RNG_STATE_BYTES, writeRngState } from './rng'

export const SNAPSHOT_MAGIC = 0x4e47454e // 'NGEN'
export const SNAPSHOT_VERSION = 4

/** Thrown when a buffer cannot be decoded (bad magic or unsupported version). */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SnapshotError'
  }
}

// Canonical config field order (all f64), followed by predatorPreyEnabled (u8) + evolutionMode (u8).
const CONFIG_F64_FIELDS = [
  'worldWidth',
  'worldHeight',
  'gridCellSize',
  'initialPopulation',
  'maxPopulation',
  'foodMaxCount',
  'foodSpawnRatePerTick',
  'foodEnergy',
  'initialEnergy',
  'maxEnergy',
  'baseMetabolismPerTick',
  'moveCostPerSpeed',
  'reproductionThreshold',
  'reproductionCost',
  'maturityAge',
  'maxAge',
  'maxSpeed',
  'maxTurnPerTick',
  'visionRange',
  'visionFovCos',
  'hiddenNeurons',
  'carnivoreFraction',
  'attackRange',
  'attackEnergyGain',
  'mutationRate',
  'mutationStrength',
  'corpseEnergyFraction',
] as const

const CONFIG_BYTES = CONFIG_F64_FIELDS.length * 8 + 2
// id4 + alive1 + 6×f64(48) + age4 + species1 + genomeOffset4 + brainStateOffset4
// + birthTick4 + generation4 + offspring4 + foodEaten4  (= 82)
// + bdSumSpeed8 + bdSumTurn8 + bdSocialTicks4 + bdStartX8 + bdStartY8  (= 36)
const ENTITY_BYTES_PER = 118
const RESOURCE_BYTES_PER = 26 // posX8 + posY8 + amount8 + alive1 + kind1

// --- SoA construction ---

function makeEntitySoA(capacity: number): EntitySoA {
  return {
    count: 0,
    capacity,
    id: new Uint32Array(capacity),
    alive: new Uint8Array(capacity),
    posX: new Float64Array(capacity),
    posY: new Float64Array(capacity),
    headingX: new Float64Array(capacity),
    headingY: new Float64Array(capacity),
    speed: new Float64Array(capacity),
    energy: new Float64Array(capacity),
    age: new Uint32Array(capacity),
    species: new Uint8Array(capacity),
    genomeOffset: new Uint32Array(capacity),
    brainStateOffset: new Uint32Array(capacity),
    birthTick: new Uint32Array(capacity),
    generation: new Uint32Array(capacity),
    offspring: new Uint32Array(capacity),
    foodEaten: new Uint32Array(capacity),
    bdSumSpeed: new Float64Array(capacity),
    bdSumTurn: new Float64Array(capacity),
    bdSocialTicks: new Uint32Array(capacity),
    bdStartX: new Float64Array(capacity),
    bdStartY: new Float64Array(capacity),
  }
}

function makeResourceSoA(capacity: number): ResourceSoA {
  return {
    count: 0,
    capacity,
    posX: new Float64Array(capacity),
    posY: new Float64Array(capacity),
    amount: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
    kind: new Uint8Array(capacity),
  }
}

export function makeWorldState(seed: bigint, config: SimConfig): WorldState {
  const hidden = Math.max(1, Math.floor(config.hiddenNeurons))
  const genomeStride = genomeStrideFor(hidden)
  const brainStride = brainStrideFor(hidden)
  const cap = config.maxPopulation
  return {
    version: SNAPSHOT_VERSION,
    seed,
    config: { ...config },
    rng: makeRng(seed),
    tick: 0,
    nextId: 1,
    creatures: makeEntitySoA(cap),
    resources: makeResourceSoA(config.foodMaxCount),
    genomeStride,
    brainStride,
    genomePool: new Float64Array(cap * genomeStride),
    brainStatePool: new Float64Array(cap * brainStride),
  }
}

// --- config (de)serialization ---

function writeConfig(view: DataView, o: number, config: SimConfig): number {
  for (const f of CONFIG_F64_FIELDS) {
    view.setFloat64(o, config[f], true)
    o += 8
  }
  view.setUint8(o, config.predatorPreyEnabled ? 1 : 0)
  o += 1
  view.setUint8(o, config.evolutionMode)
  o += 1
  return o
}

function readConfig(view: DataView, start: number): { config: SimConfig; offset: number } {
  let o = start
  const get = (): number => {
    const v = view.getFloat64(o, true)
    o += 8
    return v
  }
  const config: SimConfig = {
    worldWidth: get(),
    worldHeight: get(),
    gridCellSize: get(),
    initialPopulation: get(),
    maxPopulation: get(),
    foodMaxCount: get(),
    foodSpawnRatePerTick: get(),
    foodEnergy: get(),
    initialEnergy: get(),
    maxEnergy: get(),
    baseMetabolismPerTick: get(),
    moveCostPerSpeed: get(),
    reproductionThreshold: get(),
    reproductionCost: get(),
    maturityAge: get(),
    maxAge: get(),
    maxSpeed: get(),
    maxTurnPerTick: get(),
    visionRange: get(),
    visionFovCos: get(),
    hiddenNeurons: get(),
    carnivoreFraction: get(),
    attackRange: get(),
    attackEnergyGain: get(),
    mutationRate: get(),
    mutationStrength: get(),
    corpseEnergyFraction: get(),
    predatorPreyEnabled: view.getUint8(o) !== 0,
    evolutionMode: view.getUint8(o + 1) as EvolutionMode,
  }
  o += 2
  return { config, offset: o }
}

// --- typed-array field helpers ---

function writeU32(view: DataView, o: number, arr: Uint32Array, count: number): number {
  for (let i = 0; i < count; i++) {
    view.setUint32(o, arr[i] >>> 0, true)
    o += 4
  }
  return o
}

function writeU8(view: DataView, o: number, arr: Uint8Array, count: number): number {
  for (let i = 0; i < count; i++) {
    view.setUint8(o, arr[i])
    o += 1
  }
  return o
}

function writeF64(view: DataView, o: number, arr: Float64Array, count: number): number {
  for (let i = 0; i < count; i++) {
    let v = arr[i]
    if (v === 0) v = 0 // normalise -0 to +0 so the hash is sign-of-zero independent
    view.setFloat64(o, v, true)
    o += 8
  }
  return o
}

function readU32(view: DataView, o: number, arr: Uint32Array, count: number): number {
  for (let i = 0; i < count; i++) {
    arr[i] = view.getUint32(o, true)
    o += 4
  }
  return o
}

function readU8(view: DataView, o: number, arr: Uint8Array, count: number): number {
  for (let i = 0; i < count; i++) {
    arr[i] = view.getUint8(o)
    o += 1
  }
  return o
}

function readF64(view: DataView, o: number, arr: Float64Array, count: number): number {
  for (let i = 0; i < count; i++) {
    arr[i] = view.getFloat64(o, true)
    o += 8
  }
  return o
}

// --- world (de)serialization ---

export function serializeWorld(world: WorldState): ArrayBuffer {
  const c = world.creatures
  const r = world.resources
  const genomeLiveLen = c.count * world.genomeStride
  const brainLiveLen = c.count * world.brainStride
  const size =
    8 + // magic + version
    8 + // seed (2×u32)
    CONFIG_BYTES +
    RNG_STATE_BYTES +
    4 + // tick
    4 + // nextId
    8 + // creatures count + capacity
    c.count * ENTITY_BYTES_PER +
    8 + // resources count + capacity
    r.count * RESOURCE_BYTES_PER +
    8 + // genomeStride + brainStride
    genomeLiveLen * 8 +
    brainLiveLen * 8

  const buf = new ArrayBuffer(size)
  const view = new DataView(buf)
  let o = 0

  view.setUint32(o, SNAPSHOT_MAGIC, true)
  o += 4
  view.setUint32(o, SNAPSHOT_VERSION, true)
  o += 4
  view.setUint32(o, Number(world.seed & 0xffffffffn) >>> 0, true)
  o += 4
  view.setUint32(o, Number((world.seed >> 32n) & 0xffffffffn) >>> 0, true)
  o += 4
  o = writeConfig(view, o, world.config)
  o = writeRngState(world.rng, view, o)
  view.setUint32(o, world.tick >>> 0, true)
  o += 4
  view.setUint32(o, world.nextId >>> 0, true)
  o += 4

  view.setUint32(o, c.count, true)
  o += 4
  view.setUint32(o, c.capacity, true)
  o += 4
  o = writeU32(view, o, c.id, c.count)
  o = writeU8(view, o, c.alive, c.count)
  o = writeF64(view, o, c.posX, c.count)
  o = writeF64(view, o, c.posY, c.count)
  o = writeF64(view, o, c.headingX, c.count)
  o = writeF64(view, o, c.headingY, c.count)
  o = writeF64(view, o, c.speed, c.count)
  o = writeF64(view, o, c.energy, c.count)
  o = writeU32(view, o, c.age, c.count)
  o = writeU8(view, o, c.species, c.count)
  o = writeU32(view, o, c.genomeOffset, c.count)
  o = writeU32(view, o, c.brainStateOffset, c.count)
  o = writeU32(view, o, c.birthTick, c.count)
  o = writeU32(view, o, c.generation, c.count)
  o = writeU32(view, o, c.offspring, c.count)
  o = writeU32(view, o, c.foodEaten, c.count)
  o = writeF64(view, o, c.bdSumSpeed, c.count)
  o = writeF64(view, o, c.bdSumTurn, c.count)
  o = writeU32(view, o, c.bdSocialTicks, c.count)
  o = writeF64(view, o, c.bdStartX, c.count)
  o = writeF64(view, o, c.bdStartY, c.count)

  view.setUint32(o, r.count, true)
  o += 4
  view.setUint32(o, r.capacity, true)
  o += 4
  o = writeF64(view, o, r.posX, r.count)
  o = writeF64(view, o, r.posY, r.count)
  o = writeF64(view, o, r.amount, r.count)
  o = writeU8(view, o, r.alive, r.count)
  o = writeU8(view, o, r.kind, r.count)

  view.setUint32(o, world.genomeStride, true)
  o += 4
  view.setUint32(o, world.brainStride, true)
  o += 4
  o = writeF64(view, o, world.genomePool, genomeLiveLen)
  o = writeF64(view, o, world.brainStatePool, brainLiveLen)

  return buf
}

export function deserializeWorld(buffer: ArrayBuffer): WorldState {
  const view = new DataView(buffer)
  let o = 0
  const magic = view.getUint32(o, true)
  o += 4
  if (magic !== SNAPSHOT_MAGIC) {
    throw new SnapshotError(`bad magic 0x${magic.toString(16)} (expected NGEN)`)
  }
  const version = view.getUint32(o, true)
  o += 4
  if (version !== SNAPSHOT_VERSION) {
    throw new SnapshotError(`unsupported snapshot version ${version}`)
  }
  const seedLo = view.getUint32(o, true)
  o += 4
  const seedHi = view.getUint32(o, true)
  o += 4
  const seed = (BigInt(seedHi) << 32n) | BigInt(seedLo)
  const cfg = readConfig(view, o)
  o = cfg.offset
  const config = cfg.config
  const rng = readRngState(view, o)
  o += RNG_STATE_BYTES
  const tick = view.getUint32(o, true)
  o += 4
  const nextId = view.getUint32(o, true)
  o += 4

  const cCount = view.getUint32(o, true)
  o += 4
  const cCapacity = view.getUint32(o, true)
  o += 4
  const creatures = makeEntitySoA(cCapacity)
  creatures.count = cCount
  o = readU32(view, o, creatures.id, cCount)
  o = readU8(view, o, creatures.alive, cCount)
  o = readF64(view, o, creatures.posX, cCount)
  o = readF64(view, o, creatures.posY, cCount)
  o = readF64(view, o, creatures.headingX, cCount)
  o = readF64(view, o, creatures.headingY, cCount)
  o = readF64(view, o, creatures.speed, cCount)
  o = readF64(view, o, creatures.energy, cCount)
  o = readU32(view, o, creatures.age, cCount)
  o = readU8(view, o, creatures.species, cCount)
  o = readU32(view, o, creatures.genomeOffset, cCount)
  o = readU32(view, o, creatures.brainStateOffset, cCount)
  o = readU32(view, o, creatures.birthTick, cCount)
  o = readU32(view, o, creatures.generation, cCount)
  o = readU32(view, o, creatures.offspring, cCount)
  o = readU32(view, o, creatures.foodEaten, cCount)
  o = readF64(view, o, creatures.bdSumSpeed, cCount)
  o = readF64(view, o, creatures.bdSumTurn, cCount)
  o = readU32(view, o, creatures.bdSocialTicks, cCount)
  o = readF64(view, o, creatures.bdStartX, cCount)
  o = readF64(view, o, creatures.bdStartY, cCount)

  const rCount = view.getUint32(o, true)
  o += 4
  const rCapacity = view.getUint32(o, true)
  o += 4
  const resources = makeResourceSoA(rCapacity)
  resources.count = rCount
  o = readF64(view, o, resources.posX, rCount)
  o = readF64(view, o, resources.posY, rCount)
  o = readF64(view, o, resources.amount, rCount)
  o = readU8(view, o, resources.alive, rCount)
  o = readU8(view, o, resources.kind, rCount)

  const genomeStride = view.getUint32(o, true)
  o += 4
  const brainStride = view.getUint32(o, true)
  o += 4
  const genomePool = new Float64Array(cCapacity * genomeStride)
  o = readF64(view, o, genomePool, cCount * genomeStride)
  const brainStatePool = new Float64Array(cCapacity * brainStride)
  o = readF64(view, o, brainStatePool, cCount * brainStride)

  return {
    version,
    seed,
    config,
    rng,
    tick,
    nextId,
    creatures,
    resources,
    genomeStride,
    brainStride,
    genomePool,
    brainStatePool,
  }
}

/** Fast 64-bit world hash (hex) over the canonical serialization, EXCLUDING the magic+version header. */
export function worldHashHex(world: WorldState): string {
  const buf = serializeWorld(world)
  return hash64Hex(new Uint8Array(buf, 8))
}

/** The world hash as a bigint (parsed from worldHashHex). */
export function worldHash(world: WorldState): bigint {
  return BigInt('0x' + worldHashHex(world))
}

// --- compact seed share (seed + config only, for a fresh forkable world) ---

export interface CompactSeedShare {
  seed: bigint
  config: SimConfig
}

export function serializeSeedShare(share: CompactSeedShare): Uint8Array {
  const buf = new ArrayBuffer(8 + CONFIG_BYTES)
  const view = new DataView(buf)
  view.setUint32(0, Number(share.seed & 0xffffffffn) >>> 0, true)
  view.setUint32(4, Number((share.seed >> 32n) & 0xffffffffn) >>> 0, true)
  writeConfig(view, 8, share.config)
  return new Uint8Array(buf)
}

export function deserializeSeedShare(bytes: Uint8Array): CompactSeedShare {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const seedLo = view.getUint32(0, true)
  const seedHi = view.getUint32(4, true)
  const seed = (BigInt(seedHi) << 32n) | BigInt(seedLo)
  const { config } = readConfig(view, 8)
  return { seed, config }
}
