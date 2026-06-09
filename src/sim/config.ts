import { EVOLUTION_MODE, type SimConfig } from './types'

/**
 * Default simulation configuration. Tuned for a stable, non-collapsing ecosystem
 * that can comfortably hold 2000+ creatures. All values are part of the hash.
 */
export const DEFAULT_CONFIG: SimConfig = {
  worldWidth: 2400,
  worldHeight: 1350,
  gridCellSize: 64,
  initialPopulation: 400,
  maxPopulation: 3000,
  foodMaxCount: 1600,
  foodSpawnRatePerTick: 4,
  foodEnergy: 28,
  initialEnergy: 70,
  maxEnergy: 160,
  baseMetabolismPerTick: 0.06,
  moveCostPerSpeed: 0.04,
  reproductionThreshold: 130,
  reproductionCost: 70,
  maturityAge: 150,
  maxAge: 0,
  maxSpeed: 2.6,
  maxTurnPerTick: 0.22,
  visionRange: 64,
  visionFovCos: 0.5,
  hiddenNeurons: 6,
  predatorPreyEnabled: true,
  carnivoreFraction: 0.15,
  attackRange: 9,
  attackEnergyGain: 0.6,
  evolutionMode: EVOLUTION_MODE.Natural,
  mutationRate: 0.12,
  mutationStrength: 0.12,
  corpseEnergyFraction: 0.5,
}

/** Shallow copy of a config (all fields are primitives). */
export function cloneConfig(config: SimConfig): SimConfig {
  return { ...config }
}

/** A config with the given overrides applied on top of DEFAULT_CONFIG. */
export function makeConfig(overrides: Partial<SimConfig> = {}): SimConfig {
  return { ...DEFAULT_CONFIG, ...overrides }
}
