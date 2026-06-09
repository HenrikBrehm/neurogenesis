/**
 * worker/sim.worker — runs the authoritative simulation off the main thread.
 *
 * Drives the fixed-timestep sim via a real-time accumulator (speed scales how many ticks
 * run, never dt — preserving determinism), and posts compact transferable render frames,
 * generation telemetry, and (when a creature is selected) a brain snapshot for the
 * inspector. Decoupling the sim from rendering is what lets the app hold 60 FPS (GATE 4).
 */

import { DEFAULT_CONFIG } from '../sim/config'
import { bodyGene } from '../sim/creatures/genome'
import { BODY } from '../sim/creatures/layout'
import { decodeShare } from '../sim/share/url'
import { SPECIES, type SimConfig } from '../sim/types'
import { type InspectResult, makeWorld, SimEngine } from '../sim/world'
import { CREATURE_STRIDE, FOOD_STRIDE, type WorkerCommand } from './protocol'

interface WorkerCtx {
  postMessage(message: unknown, transfer?: Transferable[]): void
  onmessage: ((ev: { data: WorkerCommand }) => void) | null
}
const ctx = self as unknown as WorkerCtx

const DT = 1 / 60
const MAX_CATCHUP = 8

let engine: SimEngine | null = null
let running = false
let speed = 1
let selectedId = -1
let lastNowMs = 0
let accumulator = 0
let sentGenerations = 0
let timer: ReturnType<typeof setTimeout> | null = null

function parseSeed(hex: string): bigint {
  const clean = hex.startsWith('0x') ? hex : `0x${hex}`
  return BigInt(clean)
}

function startEngine(seed: bigint, config: SimConfig): void {
  engine = new SimEngine(makeWorld(seed, config))
  accumulator = 0
  sentGenerations = 0
  selectedId = -1
  ctx.postMessage({ type: 'ready', seedHex: seed.toString(16) })
  if (timer === null) {
    lastNowMs = performance.now()
    timer = setTimeout(loop, 0)
  }
}

function postInspect(r: InspectResult): void {
  ctx.postMessage({
    type: 'inspect',
    id: r.id,
    found: r.found,
    hidden: r.hidden,
    senses: Float32Array.from(r.senses),
    hiddenAct: Float32Array.from(r.hiddenAct),
    outputs: Float32Array.from(r.outputs),
    inputW: Float32Array.from(r.inputW),
    hiddenBias: Float32Array.from(r.hiddenBias),
    outputW: Float32Array.from(r.outputW),
    outputBias: Float32Array.from(r.outputBias),
    energy: r.energy,
    age: r.age,
    generation: r.generation,
    species: r.species,
    hue: r.hue,
  })
}

function postFrame(): void {
  if (!engine) return
  const w = engine.world
  const c = w.creatures
  const r = w.resources
  const gp = w.genomePool
  const gStride = w.genomeStride
  const cfg = w.config
  const n = c.count
  const creatures = new Float32Array(n * CREATURE_STRIDE)
  const ids = new Uint32Array(n)
  let herbivores = 0
  let carnivores = 0
  for (let i = 0; i < n; i++) {
    const o = i * CREATURE_STRIDE
    creatures[o] = c.posX[i]
    creatures[o + 1] = c.posY[i]
    creatures[o + 2] = bodyGene(gp, i * gStride, BODY.Hue)
    creatures[o + 3] = c.species[i]
    creatures[o + 4] = cfg.maxEnergy > 0 ? c.energy[i] / cfg.maxEnergy : 0
    ids[i] = c.id[i]
    if (c.species[i] === SPECIES.Carnivore) carnivores += 1
    else herbivores += 1
  }
  const m = r.count
  const food = new Float32Array(m * FOOD_STRIDE)
  for (let i = 0; i < m; i++) {
    food[i * 2] = r.posX[i]
    food[i * 2 + 1] = r.posY[i]
  }
  ctx.postMessage(
    {
      type: 'frame',
      tick: w.tick,
      population: n,
      herbivores,
      carnivores,
      foodCount: m,
      worldWidth: cfg.worldWidth,
      worldHeight: cfg.worldHeight,
      creatures,
      ids,
      food,
    },
    [creatures.buffer, ids.buffer, food.buffer],
  )

  const hist = engine.tracker.history
  if (hist.length > sentGenerations) {
    sentGenerations = hist.length
    ctx.postMessage({ type: 'stats', history: hist.slice() })
  }
  if (selectedId >= 0) postInspect(engine.inspectCreature(selectedId))
}

function loop(): void {
  timer = null
  if (!engine) return
  const now = performance.now()
  let elapsed = (now - lastNowMs) / 1000
  lastNowMs = now
  if (elapsed > 0.25) elapsed = 0.25
  if (running) {
    accumulator += elapsed * speed
    const cap = MAX_CATCHUP * Math.max(1, Math.ceil(speed))
    let ran = 0
    while (accumulator >= DT && ran < cap) {
      engine.step()
      accumulator -= DT
      ran += 1
    }
    if (accumulator > DT) accumulator %= DT
  }
  postFrame()
  timer = setTimeout(loop, 16)
}

ctx.onmessage = (ev): void => {
  const cmd = ev.data
  switch (cmd.type) {
    case 'init':
      startEngine(parseSeed(cmd.seedHex), cmd.config)
      break
    case 'play':
      running = true
      lastNowMs = performance.now()
      break
    case 'pause':
      running = false
      break
    case 'setSpeed':
      speed = cmd.speed
      break
    case 'setMode':
      if (engine) engine.world.config.evolutionMode = cmd.mode
      break
    case 'reseed':
      startEngine(parseSeed(cmd.seedHex), engine ? engine.world.config : DEFAULT_CONFIG)
      break
    case 'loadShare': {
      const decoded = decodeShare(cmd.token)
      startEngine(decoded.seed, decoded.config)
      break
    }
    case 'select':
      selectedId = cmd.id
      break
    default:
      break
  }
}
