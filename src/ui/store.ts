/**
 * ui/store — zustand store holding UI/control state and dispatching commands to the sim
 * worker. High-frequency render frames bypass the store (held in a ref by SimView); only
 * low-frequency state (controls, throttled stats, telemetry history, the selected brain)
 * lives here to avoid excessive re-renders.
 */

import { create } from 'zustand'
import type { GenerationStats } from '../sim/evolution/selection'
import { EVOLUTION_MODE, type EvolutionMode } from '../sim/types'
import type { InspectMessage, WorkerCommand } from '../worker/protocol'

export function randomSeedHex(): string {
  const buf = new Uint32Array(2)
  crypto.getRandomValues(buf)
  return ((BigInt(buf[0]) << 32n) | BigInt(buf[1])).toString(16)
}

export interface DisplayStats {
  tick: number
  population: number
  herbivores: number
  carnivores: number
  foodCount: number
}

interface SimStore {
  worker: Worker | null
  ready: boolean
  playing: boolean
  speed: number
  mode: EvolutionMode
  seedHex: string
  selectedId: number
  stats: DisplayStats
  fps: number
  history: GenerationStats[]
  inspect: InspectMessage | null
  ablation: boolean[]

  attach(worker: Worker): void
  send(cmd: WorkerCommand): void
  onReady(seedHex: string): void
  setStats(stats: DisplayStats): void
  setFps(fps: number): void
  setHistory(history: GenerationStats[]): void
  setInspect(inspect: InspectMessage | null): void

  togglePlay(): void
  setSpeed(speed: number): void
  setMode(mode: EvolutionMode): void
  reseed(): void
  loadShareToken(token: string): void
  select(id: number): void
  clearSelection(): void
  toggleAblation(neuron: number): void
}

export const useSimStore = create<SimStore>((set, get) => ({
  worker: null,
  ready: false,
  playing: false,
  speed: 1,
  mode: EVOLUTION_MODE.Natural,
  seedHex: '',
  selectedId: -1,
  stats: { tick: 0, population: 0, herbivores: 0, carnivores: 0, foodCount: 0 },
  fps: 0,
  history: [],
  inspect: null,
  ablation: [],

  attach(worker) {
    set({ worker })
  },
  send(cmd) {
    get().worker?.postMessage(cmd)
  },
  onReady(seedHex) {
    set({ ready: true, seedHex })
  },
  setStats(stats) {
    set({ stats })
  },
  setFps(fps) {
    set({ fps })
  },
  setHistory(history) {
    set({ history })
  },
  setInspect(inspect) {
    if (inspect && inspect.hidden !== get().ablation.length) {
      set({ inspect, ablation: new Array<boolean>(inspect.hidden).fill(false) })
    } else {
      set({ inspect })
    }
  },

  togglePlay() {
    const playing = !get().playing
    set({ playing })
    get().send({ type: playing ? 'play' : 'pause' })
  },
  setSpeed(speed) {
    set({ speed })
    get().send({ type: 'setSpeed', speed })
  },
  setMode(mode) {
    set({ mode })
    get().send({ type: 'setMode', mode })
  },
  reseed() {
    const seedHex = randomSeedHex()
    set({ selectedId: -1, inspect: null, history: [] })
    get().send({ type: 'reseed', seedHex })
  },
  loadShareToken(token) {
    set({ selectedId: -1, inspect: null, history: [] })
    get().send({ type: 'loadShare', token })
  },
  select(id) {
    set({ selectedId: id })
    get().send({ type: 'select', id })
  },
  clearSelection() {
    set({ selectedId: -1, inspect: null })
    get().send({ type: 'select', id: -1 })
  },
  toggleAblation(neuron) {
    const ablation = get().ablation.slice()
    ablation[neuron] = !ablation[neuron]
    set({ ablation })
  },
}))
