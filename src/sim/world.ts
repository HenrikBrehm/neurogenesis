/**
 * world — the deterministic simulation engine.
 *
 * Each fixed tick: sense → brain forward pass → movement, then metabolism, feeding,
 * predation, energy-based death (stable compaction), and asexual reproduction (the child
 * genome is a mutated copy of the parent). Movement is driven entirely by each creature's
 * evolved neural net (creatures/brain) reading its senses (creatures/senses).
 *
 * SimEngine owns the hashed WorldState plus non-hashed scratch (spatial grids, sense/
 * action/hidden buffers, the generation tracker), keeping the hot loop allocation-light.
 */

import { DEFAULT_CONFIG } from './config'
import { brainForward } from './creatures/brain'
import { bodyGene, dietSpecies, mutateGenomeInto, writeSeedGenome } from './creatures/genome'
import { ACTION, ACTION_COUNT, BODY, SENSE_COUNT } from './creatures/layout'
import { computeSenses } from './creatures/senses'
import { makeWorldState } from './core/serialization'
import { nextFloatRange, nextUnitVector } from './core/rng'
import { GenerationTracker } from './evolution/selection'
import { SPECIES, type SimConfig, type WorldState } from './types'
import { SpatialGrid } from './world/space'
import { wrapCoord } from './world/vec'

const BRAIN_COST_PER_NEURON = 0.0004
const REPRO_OFFSET = 4
const DEFAULT_GENERATION_TICKS = 600

/** Reusable per-tick scratch buffers (owned by the engine, never allocated in the loop). */
export interface StepScratch {
  senses: Float64Array
  actions: Float64Array
  hidden: Float64Array
}

function allocSlot(
  world: WorldState,
  x: number,
  y: number,
  hx: number,
  hy: number,
  energy: number,
  generation: number,
): number {
  const c = world.creatures
  if (c.count >= c.capacity) return -1
  const slot = c.count
  c.count += 1
  c.id[slot] = world.nextId
  world.nextId = (world.nextId + 1) >>> 0
  c.alive[slot] = 1
  c.posX[slot] = x
  c.posY[slot] = y
  c.headingX[slot] = hx
  c.headingY[slot] = hy
  c.speed[slot] = 0
  c.energy[slot] = energy
  c.age[slot] = 0
  c.birthTick[slot] = world.tick >>> 0
  c.generation[slot] = generation >>> 0
  c.offspring[slot] = 0
  c.foodEaten[slot] = 0
  c.genomeOffset[slot] = slot * world.genomeStride
  c.brainStateOffset[slot] = slot * world.brainStride
  return slot
}

/** Zero the brain state and derive species after a genome block has been written. */
function finishSpawn(world: WorldState, slot: number): void {
  const stride = world.brainStride
  const sBase = slot * stride
  for (let k = 0; k < stride; k++) world.brainStatePool[sBase + k] = 0
  world.creatures.species[slot] = dietSpecies(world.genomePool, slot * world.genomeStride)
}

function spawnFood(world: WorldState): void {
  const cfg = world.config
  const r = world.resources
  const rng = world.rng
  let toSpawn = Math.floor(cfg.foodSpawnRatePerTick)
  if (nextFloatRange(rng, 0, 1) < cfg.foodSpawnRatePerTick - toSpawn) toSpawn += 1
  for (let k = 0; k < toSpawn && r.count < r.capacity; k++) {
    const slot = r.count
    r.count += 1
    r.posX[slot] = nextFloatRange(rng, 0, cfg.worldWidth)
    r.posY[slot] = nextFloatRange(rng, 0, cfg.worldHeight)
    r.amount[slot] = cfg.foodEnergy
    r.alive[slot] = 1
  }
}

function eatFood(world: WorldState, foodGrid: SpatialGrid, i: number, radius: number): void {
  const c = world.creatures
  const r = world.resources
  let bestJ = -1
  let bestD2 = radius * radius + 1
  foodGrid.forEachInRadius(c.posX[i], c.posY[i], radius, r.posX, r.posY, (j, d2) => {
    if (r.alive[j] && r.amount[j] > 0 && d2 < bestD2) {
      bestD2 = d2
      bestJ = j
    }
  })
  if (bestJ >= 0) {
    c.energy[i] += r.amount[bestJ]
    c.foodEaten[i] = (c.foodEaten[i] + 1) >>> 0
    r.amount[bestJ] = 0
    r.alive[bestJ] = 0
  }
}

function predation(world: WorldState, creatureGrid: SpatialGrid): void {
  const c = world.creatures
  const cfg = world.config
  const radius = cfg.attackRange
  for (let i = 0; i < c.count; i++) {
    if (c.species[i] !== SPECIES.Carnivore || !c.alive[i]) continue
    let bestJ = -1
    let bestD2 = radius * radius + 1
    creatureGrid.forEachInRadius(c.posX[i], c.posY[i], radius, c.posX, c.posY, (j, d2) => {
      if (j !== i && c.alive[j] && c.species[j] === SPECIES.Herbivore && d2 < bestD2) {
        bestD2 = d2
        bestJ = j
      }
    })
    if (bestJ >= 0) {
      const gain = c.energy[bestJ] > 0 ? c.energy[bestJ] * cfg.attackEnergyGain : cfg.foodEnergy
      c.energy[i] += gain
      c.foodEaten[i] = (c.foodEaten[i] + 1) >>> 0
      if (c.energy[i] > cfg.maxEnergy) c.energy[i] = cfg.maxEnergy
      c.alive[bestJ] = 0
      c.energy[bestJ] = 0
    }
  }
}

function compactCreatures(world: WorldState): void {
  const c = world.creatures
  const gStride = world.genomeStride
  const bStride = world.brainStride
  const gp = world.genomePool
  const bp = world.brainStatePool
  let w = 0
  for (let i = 0; i < c.count; i++) {
    if (c.alive[i]) {
      if (i !== w) {
        c.id[w] = c.id[i]
        c.alive[w] = 1
        c.posX[w] = c.posX[i]
        c.posY[w] = c.posY[i]
        c.headingX[w] = c.headingX[i]
        c.headingY[w] = c.headingY[i]
        c.speed[w] = c.speed[i]
        c.energy[w] = c.energy[i]
        c.age[w] = c.age[i]
        c.species[w] = c.species[i]
        c.birthTick[w] = c.birthTick[i]
        c.generation[w] = c.generation[i]
        c.offspring[w] = c.offspring[i]
        c.foodEaten[w] = c.foodEaten[i]
        c.genomeOffset[w] = w * gStride
        c.brainStateOffset[w] = w * bStride
        const gs = i * gStride
        const gd = w * gStride
        for (let k = 0; k < gStride; k++) gp[gd + k] = gp[gs + k]
        const bs = i * bStride
        const bd = w * bStride
        for (let k = 0; k < bStride; k++) bp[bd + k] = bp[bs + k]
      }
      w += 1
    }
  }
  c.count = w
}

function compactResources(world: WorldState): void {
  const r = world.resources
  let w = 0
  for (let i = 0; i < r.count; i++) {
    if (r.alive[i] && r.amount[i] > 0) {
      if (i !== w) {
        r.posX[w] = r.posX[i]
        r.posY[w] = r.posY[i]
        r.amount[w] = r.amount[i]
        r.alive[w] = 1
      }
      w += 1
    }
  }
  r.count = w
}

function reproduce(world: WorldState, tracker: GenerationTracker | null): void {
  const c = world.creatures
  const cfg = world.config
  const rng = world.rng
  const hidden = world.brainStride
  const n = c.count
  for (let i = 0; i < n; i++) {
    if (c.count >= c.capacity) break
    if (c.alive[i] && c.energy[i] >= cfg.reproductionThreshold && c.age[i] >= cfg.maturityAge) {
      c.energy[i] -= cfg.reproductionCost
      const dir = nextUnitVector(rng)
      const ox = wrapCoord(c.posX[i] + dir[0] * REPRO_OFFSET, cfg.worldWidth)
      const oy = wrapCoord(c.posY[i] + dir[1] * REPRO_OFFSET, cfg.worldHeight)
      const slot = allocSlot(
        world,
        ox,
        oy,
        dir[0],
        dir[1],
        cfg.reproductionCost,
        c.generation[i] + 1,
      )
      if (slot >= 0) {
        mutateGenomeInto(
          world.genomePool,
          slot * world.genomeStride,
          world.genomePool,
          i * world.genomeStride,
          hidden,
          rng,
          cfg.mutationRate,
          cfg.mutationStrength,
        )
        finishSpawn(world, slot)
        c.offspring[i] = (c.offspring[i] + 1) >>> 0
        if (tracker !== null) tracker.recordBirth()
      } else {
        c.energy[i] += cfg.reproductionCost // refund: no free slot
      }
    }
  }
}

/** Advance the world by exactly one fixed tick. Pure function of (world, grids, scratch). */
export function stepWorld(
  world: WorldState,
  creatureGrid: SpatialGrid,
  foodGrid: SpatialGrid,
  scratch: StepScratch,
  tracker: GenerationTracker | null,
): void {
  const cfg = world.config
  const c = world.creatures
  const W = cfg.worldWidth
  const H = cfg.worldHeight
  const hidden = world.brainStride
  const gStride = world.genomeStride
  const gp = world.genomePool
  const bp = world.brainStatePool

  world.tick += 1
  spawnFood(world)
  foodGrid.rebuild(world.resources.count, world.resources.posX, world.resources.posY)
  creatureGrid.rebuild(c.count, c.posX, c.posY)

  for (let i = 0; i < c.count; i++) {
    const gBase = i * gStride
    const sBase = i * hidden
    const vision = cfg.visionRange * bodyGene(gp, gBase, BODY.Vision)
    computeSenses(world, creatureGrid, foodGrid, i, vision, scratch.senses)
    brainForward(
      gp,
      gBase,
      bp,
      sBase,
      hidden,
      scratch.senses,
      scratch.actions,
      scratch.hidden,
      null,
    )

    const thrust = scratch.actions[ACTION.Thrust]
    const turn =
      scratch.actions[ACTION.Turn] * cfg.maxTurnPerTick * bodyGene(gp, gBase, BODY.TurnRate)
    const hx = c.headingX[i]
    const hy = c.headingY[i]
    let nhx = hx + turn * -hy
    let nhy = hy + turn * hx
    const inv = 1 / Math.sqrt(nhx * nhx + nhy * nhy)
    nhx *= inv
    nhy *= inv
    c.headingX[i] = nhx
    c.headingY[i] = nhy
    const sp = thrust * cfg.maxSpeed * bodyGene(gp, gBase, BODY.MaxSpeed)
    c.speed[i] = sp
    c.posX[i] = wrapCoord(c.posX[i] + nhx * sp, W)
    c.posY[i] = wrapCoord(c.posY[i] + nhy * sp, H)

    const size = bodyGene(gp, gBase, BODY.Size)
    c.energy[i] -=
      cfg.baseMetabolismPerTick * size + cfg.moveCostPerSpeed * sp + BRAIN_COST_PER_NEURON * hidden
    c.age[i] = (c.age[i] + 1) >>> 0
    if (c.species[i] === SPECIES.Herbivore) eatFood(world, foodGrid, i, cfg.attackRange)
    if (c.energy[i] > cfg.maxEnergy) c.energy[i] = cfg.maxEnergy
  }

  creatureGrid.rebuild(c.count, c.posX, c.posY)
  if (cfg.predatorPreyEnabled) predation(world, creatureGrid)

  for (let i = 0; i < c.count; i++) {
    if (c.energy[i] <= 0 || (cfg.maxAge > 0 && c.age[i] >= cfg.maxAge)) {
      if (tracker !== null) {
        tracker.recordDeath((world.tick - c.birthTick[i]) >>> 0, c.offspring[i], c.foodEaten[i])
      }
      c.alive[i] = 0
    }
  }
  compactCreatures(world)
  compactResources(world)
  reproduce(world, tracker)
}

/** Create a fresh world with an initial population of seed-genome creatures. */
export function makeWorld(seed: bigint, config: SimConfig = DEFAULT_CONFIG): WorldState {
  const world = makeWorldState(seed, config)
  const rng = world.rng
  const hidden = world.brainStride
  for (let i = 0; i < config.initialPopulation; i++) {
    const x = nextFloatRange(rng, 0, config.worldWidth)
    const y = nextFloatRange(rng, 0, config.worldHeight)
    const dir = nextUnitVector(rng)
    const slot = allocSlot(world, x, y, dir[0], dir[1], config.initialEnergy, 0)
    if (slot >= 0) {
      writeSeedGenome(
        world.genomePool,
        slot * world.genomeStride,
        hidden,
        rng,
        config.carnivoreFraction,
      )
      finishSpawn(world, slot)
    }
  }
  return world
}

export interface SimEngineOptions {
  generationLengthTicks?: number
}

/** Owns a WorldState plus reusable grids/scratch and a telemetry generation tracker. */
export class SimEngine {
  readonly world: WorldState
  readonly tracker: GenerationTracker
  private readonly creatureGrid: SpatialGrid
  private readonly foodGrid: SpatialGrid
  private readonly scratch: StepScratch
  private readonly generationLengthTicks: number

  constructor(world: WorldState, options: SimEngineOptions = {}) {
    this.world = world
    const cfg = world.config
    this.creatureGrid = new SpatialGrid(
      cfg.worldWidth,
      cfg.worldHeight,
      cfg.gridCellSize,
      cfg.maxPopulation,
    )
    this.foodGrid = new SpatialGrid(
      cfg.worldWidth,
      cfg.worldHeight,
      cfg.gridCellSize,
      cfg.foodMaxCount,
    )
    this.scratch = {
      senses: new Float64Array(SENSE_COUNT),
      actions: new Float64Array(ACTION_COUNT),
      hidden: new Float64Array(world.brainStride),
    }
    this.generationLengthTicks = options.generationLengthTicks ?? DEFAULT_GENERATION_TICKS
    this.tracker = new GenerationTracker(this.generationLengthTicks)
  }

  step(): void {
    stepWorld(this.world, this.creatureGrid, this.foodGrid, this.scratch, this.tracker)
    if (this.world.tick % this.generationLengthTicks === 0) {
      this.tracker.sample(this.world.tick, this.world)
    }
  }

  run(ticks: number): void {
    for (let i = 0; i < ticks; i++) this.step()
  }
}

export function makeEngine(
  seed: bigint,
  config: SimConfig = DEFAULT_CONFIG,
  options?: SimEngineOptions,
): SimEngine {
  return new SimEngine(makeWorld(seed, config), options)
}
