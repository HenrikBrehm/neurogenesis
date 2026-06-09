import { describe, expect, it } from 'vitest'
import { makeRng, nextFloatRange } from '../core/rng'
import { SpatialGrid } from './space'
import { toroidalDist2 } from './vec'

describe('SpatialGrid', () => {
  it('reports exactly the neighbours within radius (vs brute force)', () => {
    const W = 500
    const H = 400
    const N = 300
    const rng = makeRng(1n)
    const px = new Float64Array(N)
    const py = new Float64Array(N)
    for (let i = 0; i < N; i++) {
      px[i] = nextFloatRange(rng, 0, W)
      py[i] = nextFloatRange(rng, 0, H)
    }
    const grid = new SpatialGrid(W, H, 40, N)
    grid.rebuild(N, px, py)
    const radius = 35
    for (let q = 0; q < 25; q++) {
      const qx = nextFloatRange(rng, 0, W)
      const qy = nextFloatRange(rng, 0, H)
      const got = new Set<number>()
      grid.forEachInRadius(qx, qy, radius, px, py, (j) => got.add(j))
      const expected = new Set<number>()
      for (let j = 0; j < N; j++) {
        if (toroidalDist2(qx, qy, px[j], py[j], W, H) <= radius * radius) expected.add(j)
      }
      expect([...got].sort((a, b) => a - b)).toEqual([...expected].sort((a, b) => a - b))
    }
  })

  it('wraps queries across the toroidal boundary', () => {
    const W = 200
    const H = 200
    const px = Float64Array.from([2, 198])
    const py = Float64Array.from([100, 100])
    const grid = new SpatialGrid(W, H, 40, 2)
    grid.rebuild(2, px, py)
    const got = new Set<number>()
    grid.forEachInRadius(1, 100, 10, px, py, (j) => got.add(j))
    expect(got.has(0)).toBe(true) // x=2, distance 1
    expect(got.has(1)).toBe(true) // x=198, distance 3 across the wrap
  })
})
