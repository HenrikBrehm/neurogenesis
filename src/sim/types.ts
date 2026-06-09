import type { Rng } from './core/rng'

/** Evolution / selection modes. Serialized as a u8 — values are stable. */
export const EVOLUTION_MODE = {
  Natural: 0,
  Novelty: 1,
  MapElites: 2,
} as const
export type EvolutionMode = (typeof EVOLUTION_MODE)[keyof typeof EVOLUTION_MODE]

/** Diet / species. Serialized as a u8. */
export const SPECIES = {
  Herbivore: 0,
  Carnivore: 1,
} as const
export type Species = (typeof SPECIES)[keyof typeof SPECIES]

/**
 * Full simulation configuration. Every field is part of the determinism contract:
 * it is serialized in a fixed order and included in the world hash. Add new fields
 * by APPENDING (and bumping SNAPSHOT_VERSION) — never insert in the middle.
 */
export interface SimConfig {
  // World (toroidal / wrap-around)
  worldWidth: number
  worldHeight: number
  gridCellSize: number
  // Population
  initialPopulation: number
  maxPopulation: number
  // Resources (food)
  foodMaxCount: number
  foodSpawnRatePerTick: number
  foodEnergy: number
  // Energy / metabolism
  initialEnergy: number
  maxEnergy: number
  baseMetabolismPerTick: number
  moveCostPerSpeed: number
  // Reproduction
  reproductionThreshold: number
  reproductionCost: number
  maturityAge: number
  maxAge: number
  // Movement
  maxSpeed: number
  maxTurnPerTick: number
  // Senses
  visionRange: number
  visionFovCos: number
  // Brain
  hiddenNeurons: number
  // Predator / prey
  predatorPreyEnabled: boolean
  carnivoreFraction: number
  attackRange: number
  attackEnergyGain: number
  // Evolution
  evolutionMode: EvolutionMode
  mutationRate: number
  mutationStrength: number
  // Ecology: fraction of a base meal a dead creature leaves behind as scavengeable food
  // (recycles energy and softens predator-prey boom-bust). 0 disables corpses.
  corpseEnergyFraction: number
}

/**
 * Creature storage as a Structure-of-Arrays. Live entities are kept densely packed
 * in [0, count); on death the array is compacted so the live prefix is canonical.
 * `genomeOffset` / `brainStateOffset` index into the shared pools on WorldState.
 */
export interface EntitySoA {
  count: number
  capacity: number
  id: Uint32Array
  alive: Uint8Array
  posX: Float64Array
  posY: Float64Array
  headingX: Float64Array
  headingY: Float64Array
  speed: Float64Array
  energy: Float64Array
  age: Uint32Array
  species: Uint8Array
  genomeOffset: Uint32Array
  brainStateOffset: Uint32Array
  // Lifetime stats (heritable bookkeeping for fitness + telemetry).
  birthTick: Uint32Array
  generation: Uint32Array
  offspring: Uint32Array
  foodEaten: Uint32Array
  // Behaviour-descriptor accumulators (quality-diversity selection + diversity telemetry).
  bdSumSpeed: Float64Array
  bdSumTurn: Float64Array
  bdSocialTicks: Uint32Array
  bdStartX: Float64Array
  bdStartY: Float64Array
}

/** Food storage as a Structure-of-Arrays, densely packed in [0, count). */
export interface ResourceSoA {
  count: number
  capacity: number
  posX: Float64Array
  posY: Float64Array
  amount: Float64Array
  alive: Uint8Array
  /** 0 = plant (herbivore food), 1 = corpse (carnivore-only meat). */
  kind: Uint8Array
}

/**
 * The canonical world state. This is the ONLY definition of "what the world is".
 * Everything that influences the world hash lives here; wall-clock, render state
 * and UI must remain hash-irrelevant.
 */
export interface WorldState {
  readonly version: number
  seed: bigint
  config: SimConfig
  rng: Rng
  tick: number
  nextId: number
  creatures: EntitySoA
  resources: ResourceSoA
  /** Float64 count per creature genome block (body genes + weights). */
  genomeStride: number
  /** Float64 count per creature recurrent brain-state block (hidden activations). */
  brainStride: number
  /** Packed genome blocks: slot i lives at [i*genomeStride, (i+1)*genomeStride). */
  genomePool: Float64Array
  /** Packed recurrent brain-state blocks: slot i at [i*brainStride, (i+1)*brainStride). */
  brainStatePool: Float64Array
}
