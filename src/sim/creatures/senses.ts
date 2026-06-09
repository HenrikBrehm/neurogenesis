/**
 * creatures/senses — builds the fixed-length sensory input vector each tick, with no
 * trigonometry. Heading is a stored unit vector; directions to targets are scored by
 * dot product (forward alignment) and cross product (left/right lateral). Vision uses
 * the spatial grid for nearest food / prey / threat. Allocation-free on the hot path:
 * neighbour indices are gathered into a caller-owned scratch buffer (no closures).
 */

import { SPECIES, type WorldState } from '../types'
import type { SpatialGrid } from '../world/space'
import { wrapDelta } from '../world/vec'
import { SENSE } from './layout'

const OSC_PERIOD = 120
const PROXIMITY_SCALE = 10

export function computeSenses(
  world: WorldState,
  creatureGrid: SpatialGrid,
  foodGrid: SpatialGrid,
  i: number,
  visionRange: number,
  out: Float64Array,
  cand: Int32Array,
): void {
  const c = world.creatures
  const r = world.resources
  const cfg = world.config
  const px = c.posX[i]
  const py = c.posY[i]
  const hx = c.headingX[i]
  const hy = c.headingY[i]
  const W = cfg.worldWidth
  const H = cfg.worldHeight

  out[SENSE.Bias] = 1
  out[SENSE.EnergyNorm] = cfg.maxEnergy > 0 ? c.energy[i] / cfg.maxEnergy : 0
  out[SENSE.AgeNorm] = Math.min(c.age[i] / 600, 1)
  out[SENSE.SpeedNorm] = cfg.maxSpeed > 0 ? c.speed[i] / cfg.maxSpeed : 0

  // Nearest food within vision.
  let fJ = -1
  let fD2 = Infinity
  const fn = foodGrid.collectInRadius(px, py, visionRange, r.posX, r.posY, cand)
  for (let q = 0; q < fn; q++) {
    const j = cand[q]
    if (!r.alive[j] || r.amount[j] <= 0) continue
    const dx = wrapDelta(r.posX[j] - px, W)
    const dy = wrapDelta(r.posY[j] - py, H)
    const d2 = dx * dx + dy * dy
    if (d2 < fD2) {
      fD2 = d2
      fJ = j
    }
  }
  if (fJ >= 0) {
    const dx = wrapDelta(r.posX[fJ] - px, W)
    const dy = wrapDelta(r.posY[fJ] - py, H)
    const d = Math.sqrt(fD2)
    const inv = d > 1e-6 ? 1 / d : 0
    const ux = dx * inv
    const uy = dy * inv
    out[SENSE.FoodDot] = hx * ux + hy * uy
    out[SENSE.FoodLateral] = hx * uy - hy * ux
    out[SENSE.FoodInvDist] = 1 / (1 + d)
  } else {
    out[SENSE.FoodDot] = 0
    out[SENSE.FoodLateral] = 0
    out[SENSE.FoodInvDist] = 0
  }

  // Nearest prey (herbivore) and threat (carnivore), plus a crude neighbour density.
  let preyJ = -1
  let preyD2 = Infinity
  let threatJ = -1
  let threatD2 = Infinity
  let neighbours = 0
  const cn = creatureGrid.collectInRadius(px, py, visionRange, c.posX, c.posY, cand)
  for (let q = 0; q < cn; q++) {
    const j = cand[q]
    if (j === i) continue
    neighbours += 1
    const dx = wrapDelta(c.posX[j] - px, W)
    const dy = wrapDelta(c.posY[j] - py, H)
    const d2 = dx * dx + dy * dy
    if (c.species[j] === SPECIES.Herbivore) {
      if (d2 < preyD2) {
        preyD2 = d2
        preyJ = j
      }
    } else if (d2 < threatD2) {
      threatD2 = d2
      threatJ = j
    }
  }

  if (preyJ >= 0) {
    const dx = wrapDelta(c.posX[preyJ] - px, W)
    const dy = wrapDelta(c.posY[preyJ] - py, H)
    const d = Math.sqrt(preyD2)
    const inv = d > 1e-6 ? 1 / d : 0
    out[SENSE.PreyDot] = hx * (dx * inv) + hy * (dy * inv)
    out[SENSE.PreyInvDist] = 1 / (1 + d)
  } else {
    out[SENSE.PreyDot] = 0
    out[SENSE.PreyInvDist] = 0
  }

  if (threatJ >= 0) {
    const dx = wrapDelta(c.posX[threatJ] - px, W)
    const dy = wrapDelta(c.posY[threatJ] - py, H)
    const d = Math.sqrt(threatD2)
    const inv = d > 1e-6 ? 1 / d : 0
    out[SENSE.ThreatDot] = hx * (dx * inv) + hy * (dy * inv)
    out[SENSE.ThreatInvDist] = 1 / (1 + d)
  } else {
    out[SENSE.ThreatDot] = 0
    out[SENSE.ThreatInvDist] = 0
  }

  out[SENSE.Proximity] = Math.min(neighbours / PROXIMITY_SCALE, 1)
  const phase = (world.tick % OSC_PERIOD) / OSC_PERIOD
  out[SENSE.Oscillator] = Math.abs(phase * 2 - 1) * 2 - 1
}
