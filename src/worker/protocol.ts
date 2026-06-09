/**
 * worker/protocol — message contract between the main thread (UI + rendering) and the
 * simulation WebWorker. The worker owns the authoritative deterministic sim; the main
 * thread only renders snapshots and issues commands, so rendering is fully decoupled
 * from the fixed-timestep simulation (USP #1 / GATE 4).
 */

import type { GenerationStats } from '../sim/evolution/selection'
import type { EvolutionMode, SimConfig } from '../sim/types'

/** Float32s per creature in a render frame: x, y, hue, species, energyFrac. */
export const CREATURE_STRIDE = 5
/** Float32s per food item: x, y. */
export const FOOD_STRIDE = 2

export type WorkerCommand =
  | { type: 'init'; seedHex: string; config: SimConfig }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'setSpeed'; speed: number }
  | { type: 'setMode'; mode: EvolutionMode }
  | { type: 'reseed'; seedHex: string }
  | { type: 'loadShare'; token: string }
  | { type: 'select'; id: number }

export interface FrameMessage {
  type: 'frame'
  tick: number
  population: number
  herbivores: number
  carnivores: number
  foodCount: number
  worldWidth: number
  worldHeight: number
  creatures: Float32Array
  ids: Uint32Array
  food: Float32Array
}

export interface StatsMessage {
  type: 'stats'
  history: GenerationStats[]
}

export interface InspectMessage {
  type: 'inspect'
  id: number
  found: boolean
  hidden: number
  senses: Float32Array
  hiddenAct: Float32Array
  outputs: Float32Array
  inputW: Float32Array
  hiddenBias: Float32Array
  outputW: Float32Array
  outputBias: Float32Array
  energy: number
  age: number
  generation: number
  species: number
  hue: number
}

export interface ReadyMessage {
  type: 'ready'
  seedHex: string
}

export type WorkerEvent = FrameMessage | StatsMessage | InspectMessage | ReadyMessage
