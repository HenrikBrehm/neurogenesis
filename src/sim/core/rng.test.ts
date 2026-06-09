import { describe, expect, it } from 'vitest'
import {
  cloneRng,
  makeRng,
  nextFloat01,
  nextGaussian,
  nextIntBelow,
  nextU32,
  nextUnitVector,
  readRngState,
  RNG_STATE_BYTES,
  shuffleInPlace,
  splitRng,
  writeRngState,
} from './rng'

const GOLDEN_SEED = 0x9e3779b97f4a7c15n
// Locks the sfc32 algorithm + seeding forever. Regenerate only on an intentional change.
const GOLDEN_16 = [
  2084683660, 1549795829, 615262642, 3037705784, 1208121740, 2564213856, 1645151306, 939619130,
  3657217439, 1819032157, 128407345, 2938095374, 2274613138, 1983078112, 2387383740, 2815644436,
]

// NOTE: aggregate inside hot loops and assert once — calling expect() per iteration
// makes statistical loops far too slow.
describe('sfc32 rng', () => {
  it('matches the golden vector', () => {
    const rng = makeRng(GOLDEN_SEED)
    const out = Array.from({ length: 16 }, () => nextU32(rng))
    expect(out).toEqual(GOLDEN_16)
  })

  it('produces an identical stream for the same seed (1e5 draws)', () => {
    const a = makeRng(123n)
    const b = makeRng(123n)
    let mismatch = 0
    for (let i = 0; i < 100_000; i++) if (nextU32(a) !== nextU32(b)) mismatch += 1
    expect(mismatch).toBe(0)
  })

  it('diverges for different seeds', () => {
    const a = makeRng(1n)
    const b = makeRng(2n)
    let diff = false
    for (let i = 0; i < 16; i++) if (nextU32(a) !== nextU32(b)) diff = true
    expect(diff).toBe(true)
  })

  it('keeps nextU32 within [0, 2^32)', () => {
    const rng = makeRng(99n)
    let violations = 0
    for (let i = 0; i < 100_000; i++) {
      const v = nextU32(rng)
      if (!Number.isInteger(v) || v < 0 || v >= 4294967296) violations += 1
    }
    expect(violations).toBe(0)
  })

  it('keeps nextFloat01 within [0, 1) and roughly uniform', () => {
    const rng = makeRng(7n)
    let violations = 0
    let mn = 1
    let mx = 0
    let sum = 0
    const n = 200_000
    for (let i = 0; i < n; i++) {
      const f = nextFloat01(rng)
      if (f < 0 || f >= 1) violations += 1
      if (f < mn) mn = f
      if (f > mx) mx = f
      sum += f
    }
    expect(violations).toBe(0)
    expect(mn).toBeLessThan(0.01)
    expect(mx).toBeGreaterThan(0.99)
    expect(Math.abs(sum / n - 0.5)).toBeLessThan(0.01)
  })

  it('nextIntBelow is in-range and unbiased', () => {
    const rng = makeRng(5n)
    const k = 7
    const counts = new Array<number>(k).fill(0)
    const n = 700_000
    let outOfRange = 0
    for (let i = 0; i < n; i++) {
      const v = nextIntBelow(rng, k)
      if (v < 0 || v >= k) outOfRange += 1
      else counts[v] += 1
    }
    expect(outOfRange).toBe(0)
    const expected = n / k
    for (const c of counts) expect(Math.abs(c - expected) / expected).toBeLessThan(0.05)
  })

  it('nextGaussian approximates N(0,1) and is always finite', () => {
    const rng = makeRng(9n)
    let nonFinite = 0
    let s = 0
    let ss = 0
    const n = 200_000
    for (let i = 0; i < n; i++) {
      const g = nextGaussian(rng, 0, 1)
      if (!Number.isFinite(g)) nonFinite += 1
      s += g
      ss += g * g
    }
    const mean = s / n
    const std = Math.sqrt(ss / n - mean * mean)
    expect(nonFinite).toBe(0)
    expect(Math.abs(mean)).toBeLessThan(0.02)
    expect(Math.abs(std - 1)).toBeLessThan(0.03)
  })

  it('nextUnitVector is always unit length', () => {
    const rng = makeRng(11n)
    let maxErr = 0
    for (let i = 0; i < 50_000; i++) {
      const [x, y] = nextUnitVector(rng)
      const err = Math.abs(x * x + y * y - 1)
      if (err > maxErr) maxErr = err
    }
    expect(maxErr).toBeLessThan(1e-9)
  })

  it('round-trips state through a DataView and continues the same stream', () => {
    const rng = makeRng(42n)
    for (let i = 0; i < 2500; i++) nextU32(rng)
    const view = new DataView(new ArrayBuffer(RNG_STATE_BYTES))
    writeRngState(rng, view, 0)
    const tail = Array.from({ length: 2500 }, () => nextU32(rng))
    const restored = readRngState(view, 0)
    const tail2 = Array.from({ length: 2500 }, () => nextU32(restored))
    expect(tail2).toEqual(tail)
  })

  it('splitRng is pure and reproducible', () => {
    const parent = makeRng(77n)
    const before = cloneRng(parent)
    const a1 = splitRng(parent, 1)
    const a2 = splitRng(parent, 1)
    const b1 = splitRng(parent, 2)
    expect(parent).toEqual(before)
    expect(nextU32(a1)).toBe(nextU32(a2))
    expect(nextU32(splitRng(before, 1))).not.toBe(nextU32(b1))
  })

  it('shuffleInPlace is a deterministic permutation', () => {
    const r1 = makeRng(3n)
    const r2 = makeRng(3n)
    const a = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    const b = [...a]
    shuffleInPlace(r1, a)
    shuffleInPlace(r2, b)
    expect(a).toEqual(b)
    expect([...a].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })
})
