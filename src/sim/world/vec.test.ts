import { describe, expect, it } from 'vitest'
import { clamp, dot, length, toroidalDist2, wrapCoord, wrapDelta } from './vec'

describe('vec', () => {
  it('wrapCoord maps into [0, size)', () => {
    expect(wrapCoord(5, 10)).toBe(5)
    expect(wrapCoord(-1, 10)).toBe(9)
    expect(wrapCoord(12, 10)).toBe(2)
    expect(wrapCoord(10, 10)).toBe(0)
  })

  it('wrapDelta gives the shortest signed delta', () => {
    expect(wrapDelta(1, 10)).toBe(1)
    expect(wrapDelta(9, 10)).toBe(-1)
    expect(wrapDelta(-9, 10)).toBe(1)
    expect(wrapDelta(6, 10)).toBe(-4)
  })

  it('toroidalDist2 measures across the seam', () => {
    expect(toroidalDist2(1, 0, 9, 0, 10, 10)).toBe(4) // distance 2 across the wrap
    expect(toroidalDist2(0, 0, 0, 0, 10, 10)).toBe(0)
  })

  it('length and dot', () => {
    expect(length(3, 4)).toBe(5)
    expect(dot(1, 2, 3, 4)).toBe(11)
  })

  it('clamp', () => {
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(-1, 0, 10)).toBe(0)
    expect(clamp(11, 0, 10)).toBe(10)
  })
})
