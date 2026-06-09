/**
 * world — the deterministic simulation engine.
 *
 * `stepWorld` advances the world by exactly one fixed tick. Phase 1 uses a
 * placeholder random-walk for movement (driven only by the seeded RNG); Phase 2
 * replaces that with genome-built brains. Everything else — food, energy,
 * predation, death (stable compaction), reproduction — is already in place so the
 * determinism gate exercises real dynamics.
 *
 * SimEngine owns the hashed WorldState plus non-hashed scratch (the spatial grids),
 * keeping per-tick allocation out of the hot loop.
 */

import { DEFAULT_CONFIG } from './config'
import { makeWorldState } from './core/serialization'
import { nextFloat01, nextFloatRange, nextUnitVector } from './core/rng'
import { SPECIES, type SimConfig, type WorldState } from './types'
import { SpatialGrid } from './world/space'
import { wrapCoord } from './world/vec'

/** Append a creature to the live prefix. Returns its slot, or -1 if at capacity. */
export function spawnCreature(
  world: WorldState,
  x: number,
  y: number,
  headingX: number,
  headingY: number,
  energy: number,
  species: number,
): number {
  const c = world.creatures
  if (c.count >= c.capacity) return -1
  const i = c.count
  c.count += 1
  c.id[i] = world.nextId
  world.nextId = (world.nextId + 1) >>> 0
  c.alive[i] = 1
  c.posX[i] = x
  c.posY[i] = y
  c.headingX[i] = headingX
  c.headingY[i] = headingY
  c.speed[i] = 0
  c.energy[i] = energy
  c.age[i] = 0
  c.species[i] = species
  c.genomeOffset[i] = 0
  c.brainStateOffset[i] = 0
  return i
}

function spawnFood(world: WorldState): void {
  const cfg = world.config
  const r = world.resources
  const rng = world.rng
  let toSpawn = Math.floor(cfg.foodSpawnRatePerTick)
  if (nextFloat01(rng) < cfg.foodSpawnRatePerTick - toSpawn) toSpawn += 1
  for (let k = 0; k < toSpawn && r.count < r.capacity; k++) {
    const slot = r.count
    r.count += 1
    r.posX[slot] = nextFloatRange(rng, 0, cfg.worldWidth)
    r.posY[slot] = nextFloatRange(rng, 0, cfg.worldHeight)
    r.amount[slot] = cfg.foodEnergy
    r.alive[slot] = 1
  }
}

function eatFood(world: WorldState, foodGrid: SpatialGrid, i: number): void {
  const c = world.creatures
  const r = world.resources
  const radius = world.config.attackRange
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
      if (c.energy[i] > cfg.maxEnergy) c.energy[i] = cfg.maxEnergy
      c.alive[bestJ] = 0
      c.energy[bestJ] = 0
    }
  }
}

function compactCreatures(world: WorldState): void {
  const c = world.creatures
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
        c.genomeOffset[w] = c.genomeOffset[i]
        c.brainStateOffset[w] = c.brainStateOffset[i]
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

function reproduce(world: WorldState): void {
  const c = world.creatures
  const cfg = world.config
  const rng = world.rng
  const n = c.count
  for (let i = 0; i < n; i++) {
    if (c.count >= c.capacity) break
    if (c.energy[i] >= cfg.reproductionThreshold && c.age[i] >= cfg.maturityAge) {
      c.energy[i] -= cfg.reproductionCost
      const dir = nextUnitVector(rng)
      const ox = wrapCoord(c.posX[i] + dir[0] * 4, cfg.worldWidth)
      const oy = wrapCoord(c.posY[i] + dir[1] * 4, cfg.worldHeight)
      spawnCreature(world, ox, oy, dir[0], dir[1], cfg.reproductionCost, c.species[i])
    }
  }
}

/** Advance the world by exactly one fixed tick. Pure function of (world, grids). */
export function stepWorld(
  world: WorldState,
  creatureGrid: SpatialGrid,
  foodGrid: SpatialGrid,
): void {
  const cfg = world.config
  const c = world.creatures
  const rng = world.rng
  world.tick += 1

  spawnFood(world)
  foodGrid.rebuild(world.resources.count, world.resources.posX, world.resources.posY)

  for (let i = 0; i < c.count; i++) {
    // Placeholder random-walk steering (Phase 2 replaces this with brain output).
    const turn = nextFloatRange(rng, -cfg.maxTurnPerTick, cfg.maxTurnPerTick)
    const hx = c.headingX[i]
    const hy = c.headingY[i]
    let nhx = hx + turn * -hy
    let nhy = hy + turn * hx
    const inv = 1 / Math.sqrt(nhx * nhx + nhy * nhy)
    nhx *= inv
    nhy *= inv
    c.headingX[i] = nhx
    c.headingY[i] = nhy
    const sp = cfg.maxSpeed * (0.4 + 0.6 * nextFloat01(rng))
    c.speed[i] = sp
    c.posX[i] = wrapCoord(c.posX[i] + nhx * sp, cfg.worldWidth)
    c.posY[i] = wrapCoord(c.posY[i] + nhy * sp, cfg.worldHeight)
    c.energy[i] -= cfg.baseMetabolismPerTick + cfg.moveCostPerSpeed * sp
    c.age[i] = (c.age[i] + 1) >>> 0
    if (c.species[i] === SPECIES.Herbivore) eatFood(world, foodGrid, i)
    if (c.energy[i] > cfg.maxEnergy) c.energy[i] = cfg.maxEnergy
  }

  creatureGrid.rebuild(c.count, c.posX, c.posY)
  if (cfg.predatorPreyEnabled) predation(world, creatureGrid)

  for (let i = 0; i < c.count; i++) {
    if (c.energy[i] <= 0 || (cfg.maxAge > 0 && c.age[i] >= cfg.maxAge)) c.alive[i] = 0
  }
  compactCreatures(world)
  compactResources(world)
  reproduce(world)
}

/** Create a fresh world with an initial population placed via the seeded RNG. */
export function makeWorld(seed: bigint, config: SimConfig = DEFAULT_CONFIG): WorldState {
  const world = makeWorldState(seed, config)
  const rng = world.rng
  for (let i = 0; i < config.initialPopulation; i++) {
    const x = nextFloatRange(rng, 0, config.worldWidth)
    const y = nextFloatRange(rng, 0, config.worldHeight)
    const dir = nextUnitVector(rng)
    const isCarnivore = config.predatorPreyEnabled && nextFloat01(rng) < config.carnivoreFraction
    const species = isCarnivore ? SPECIES.Carnivore : SPECIES.Herbivore
    spawnCreature(world, x, y, dir[0], dir[1], config.initialEnergy, species)
  }
  return world
}

/** Owns a WorldState plus reusable spatial grids; drives the per-tick step. */
export class SimEngine {
  readonly world: WorldState
  private readonly creatureGrid: SpatialGrid
  private readonly foodGrid: SpatialGrid

  constructor(world: WorldState) {
    this.world = world
    const cfg = world.config
    this.creatureGrid = new SpatialGrid(
      cfg.worldWidth,
      cfg.worldHeight,
      cfg.gridCellSize,
      cfg.maxPopulation,
    )
    this.foodGrid = new SpatialGrid(cfg.worldWidth, cfg.worldHeight, cfg.gridCellSize, cfg.foodMaxCount)
  }

  step(): void {
    stepWorld(this.world, this.creatureGrid, this.foodGrid)
  }

  run(ticks: number): void {
    for (let i = 0; i < ticks; i++) this.step()
  }
}

export function makeEngine(seed: bigint, config: SimConfig = DEFAULT_CONFIG): SimEngine {
  return new SimEngine(makeWorld(seed, config))
}
