import { makeConfig } from '../sim/config'
import type { SimConfig } from '../sim/types'

/** The configuration the live app boots with: a large, food-rich predator-prey world. */
export const APP_CONFIG: SimConfig = makeConfig({
  worldWidth: 2400,
  worldHeight: 1350,
  gridCellSize: 64,
  initialPopulation: 800,
  maxPopulation: 3000,
  foodMaxCount: 2400,
  foodSpawnRatePerTick: 18,
  foodEnergy: 26,
  predatorPreyEnabled: true,
  carnivoreFraction: 0.08,
  baseMetabolismPerTick: 0.05,
  moveCostPerSpeed: 0.02,
  reproductionThreshold: 120,
  reproductionCost: 60,
  maturityAge: 120,
  visionRange: 64,
  hiddenNeurons: 6,
})
