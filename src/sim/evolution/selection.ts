/**
 * evolution/selection — natural (energy-based) selection is endogenous: a creature
 * lives and reproduces iff its energy economy is positive, so this module does NOT cull
 * or pick parents. It defines a derived lifetime-fitness scalar (for observability) and
 * a GenerationTracker that aggregates death/birth events into fixed-tick generation
 * cohorts for telemetry and the "mean fitness rises over generations" gate.
 *
 * The tracker is a pure observer of the deterministic sim (fed events in slot order); it
 * never mutates world state, so it cannot affect the determinism world hash.
 */

import { SPECIES, type WorldState } from '../types'
import {
  BD_DIM,
  behaviorDiversity,
  computePopulationDescriptors,
  nicheCoverage,
} from './descriptor'

export interface FitnessWeights {
  lifespan: number
  offspring: number
  food: number
}

export const DEFAULT_FITNESS_WEIGHTS: FitnessWeights = {
  lifespan: 0.01,
  offspring: 5,
  food: 1,
}

export function computeFitness(
  lifespanTicks: number,
  offspring: number,
  foodEaten: number,
  w: FitnessWeights = DEFAULT_FITNESS_WEIGHTS,
): number {
  return w.lifespan * lifespanTicks + w.offspring * offspring + w.food * foodEaten
}

export interface GenerationStats {
  generationIndex: number
  tick: number
  population: number
  births: number
  deaths: number
  meanFitness: number
  maxFitness: number
  meanLifespan: number
  herbivores: number
  carnivores: number
  behaviorDiversity: number
  nicheCoverage: number
}

/** Aggregates lifetime stats of creatures dying within each fixed-length generation window. */
export class GenerationTracker {
  readonly generationLengthTicks: number
  readonly history: GenerationStats[] = []
  private readonly weights: FitnessWeights
  private genIndex = 0
  private deaths = 0
  private births = 0
  private fitnessSum = 0
  private fitnessMax = 0
  private lifespanSum = 0

  constructor(generationLengthTicks: number, weights: FitnessWeights = DEFAULT_FITNESS_WEIGHTS) {
    this.generationLengthTicks = generationLengthTicks
    this.weights = weights
  }

  recordDeath(lifespanTicks: number, offspring: number, foodEaten: number): void {
    const f = computeFitness(lifespanTicks, offspring, foodEaten, this.weights)
    this.deaths += 1
    this.fitnessSum += f
    if (f > this.fitnessMax) this.fitnessMax = f
    this.lifespanSum += lifespanTicks
  }

  recordBirth(): void {
    this.births += 1
  }

  /** Close the current generation window and emit its stats. */
  sample(tick: number, world: WorldState): GenerationStats {
    const c = world.creatures
    let herbivores = 0
    let carnivores = 0
    for (let i = 0; i < c.count; i++) {
      if (c.species[i] === SPECIES.Carnivore) carnivores += 1
      else herbivores += 1
    }
    const descriptors = new Float64Array(c.count * BD_DIM)
    computePopulationDescriptors(world, descriptors)
    const stats: GenerationStats = {
      generationIndex: this.genIndex,
      tick,
      population: c.count,
      births: this.births,
      deaths: this.deaths,
      meanFitness: this.deaths > 0 ? this.fitnessSum / this.deaths : 0,
      maxFitness: this.fitnessMax,
      meanLifespan: this.deaths > 0 ? this.lifespanSum / this.deaths : 0,
      herbivores,
      carnivores,
      behaviorDiversity: behaviorDiversity(descriptors, c.count),
      nicheCoverage: nicheCoverage(descriptors, c.count),
    }
    this.history.push(stats)
    this.genIndex += 1
    this.deaths = 0
    this.births = 0
    this.fitnessSum = 0
    this.fitnessMax = 0
    this.lifespanSum = 0
    return stats
  }
}
