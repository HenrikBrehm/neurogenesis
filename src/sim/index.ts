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
export {
  type SimEngineOptions,
  type StepScratch,
  SimEngine,
  makeEngine,
  makeWorld,
  stepWorld,
} from './world'

export * from './creatures/layout'
export { brainForward, fastSigmoid, fastTanh, readHiddenActivations } from './creatures/brain'
export { dietSpecies, bodyGene, writeSeedGenome, mutateGenomeInto } from './creatures/genome'
export { computeSenses } from './creatures/senses'
export {
  type FitnessWeights,
  type GenerationStats,
  DEFAULT_FITNESS_WEIGHTS,
  GenerationTracker,
  computeFitness,
} from './evolution/selection'
export {
  BD_DIM,
  NICHE_COUNT,
  behaviorDiversity,
  computePopulationDescriptors,
  nicheCoverage,
  nicheIndexAt,
  writeDescriptor,
} from './evolution/descriptor'
export { selectNoveltyParent } from './evolution/novelty'
export {
  type MapElitesArchive,
  archiveConsider,
  makeMapElitesArchive,
  selectArchiveNiche,
} from './evolution/mapelites'
export {
  SHARE_PARAM,
  buildShareHash,
  decodeBase64Url,
  decodeShare,
  encodeBase64Url,
  encodeShare,
  parseShareHash,
} from './share/url'
