/** Public surface of the deterministic simulation core. */

export * from './types'
export * from './config'

export {
  type Rng,
  makeRng,
  cloneRng,
  nextU32,
  nextFloat01,
  nextFloatRange,
  nextIntBelow,
  nextIntRange,
  nextBool,
  nextGaussian,
  nextUnitVector,
  splitRng,
  shuffleInPlace,
} from './core/rng'

export {
  type SimClock,
  type StepFn,
  type RealtimePump,
  type RealtimePumpOptions,
  makeSimClock,
  advanceByTicks,
  advanceByRealTime,
  interpolationAlpha,
  makeRealtimePump,
  TICKS_PER_SECOND,
  FIXED_DT_SECONDS,
  MAX_CATCHUP_TICKS_PER_FRAME,
} from './core/sim-clock'

export {
  type CompactSeedShare,
  SNAPSHOT_MAGIC,
  SNAPSHOT_VERSION,
  SnapshotError,
  makeWorldState,
  serializeWorld,
  deserializeWorld,
  worldHash,
  worldHashHex,
  serializeSeedShare,
  deserializeSeedShare,
} from './core/serialization'

export { SpatialGrid } from './world/space'
export { SimEngine, makeEngine, makeWorld, stepWorld, spawnCreature } from './world'
