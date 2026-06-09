/**
 * core/rng — sfc32 PRNG, the single legal source of randomness in sim code.
 *
 * sfc32 (Small Fast Counter, 4×u32 state) runs entirely on 32-bit integer ops
 * (add / xor / shift, normalised with `| 0` and `>>> 0`). It uses NO 64-bit or
 * BigInt math on the hot path, so its output stream is bit-identical across every
 * JS engine and platform. BigInt is used ONLY at the seeding boundary (makeRng /
 * splitRng), never per draw.
 *
 * All distribution helpers are transcendental-free (no sin/cos/exp/log): Gaussian
 * via the Irwin-Hall approximation, unit vectors via rejection sampling + 1/sqrt.
 * sqrt is allowed (IEEE-754 deterministic).
 */

export type Rng = { s0: number; s1: number; s2: number; s3: number }

/** Serialized RNG state size in bytes (4 × u32). */
export const RNG_STATE_BYTES = 16

/** Exact 2^-32, used to map a u32 into [0, 1). */
const TWO_POW_NEG_32 = 2.3283064365386963e-10

const MASK_64 = 0xffffffffffffffffn
const GOLDEN_GAMMA = 0x9e3779b97f4a7c15n

export function rngFromState(s0: number, s1: number, s2: number, s3: number): Rng {
  return { s0: s0 >>> 0, s1: s1 >>> 0, s2: s2 >>> 0, s3: s3 >>> 0 }
}

export function cloneRng(rng: Rng): Rng {
  return { s0: rng.s0, s1: rng.s1, s2: rng.s2, s3: rng.s3 }
}

/** Advance the generator and return the next unsigned 32-bit integer. Mutates `rng`. */
export function nextU32(rng: Rng): number {
  const a = rng.s0
  const b = rng.s1
  const c = rng.s2
  const d = rng.s3
  const t = (((a + b) | 0) + d) | 0
  rng.s0 = b ^ (b >>> 9)
  rng.s1 = (c + (c << 3)) | 0
  rng.s2 = (((c << 21) | (c >>> 11)) + t) | 0
  rng.s3 = (d + 1) | 0
  return t >>> 0
}

/** Construct a generator from a 64-bit seed (splitmix64 expansion + warm-up). */
export function makeRng(seed: bigint): Rng {
  let s = seed & MASK_64
  const draw = (): bigint => {
    s = (s + GOLDEN_GAMMA) & MASK_64
    let z = s
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK_64
    return (z ^ (z >> 31n)) & MASK_64
  }
  const w0 = draw()
  const w1 = draw()
  const rng: Rng = {
    s0: Number(w0 & 0xffffffffn) >>> 0,
    s1: Number((w0 >> 32n) & 0xffffffffn) >>> 0,
    s2: Number(w1 & 0xffffffffn) >>> 0,
    s3: Number((w1 >> 32n) & 0xffffffffn) >>> 0,
  }
  // sfc32 mixes poorly for the first few outputs after seeding; warm up.
  for (let i = 0; i < 16; i++) nextU32(rng)
  return rng
}

/** Uniform float in [0, 1). */
export function nextFloat01(rng: Rng): number {
  return nextU32(rng) * TWO_POW_NEG_32
}

/** Uniform float in [minInclusive, maxExclusive). */
export function nextFloatRange(rng: Rng, minInclusive: number, maxExclusive: number): number {
  return minInclusive + (maxExclusive - minInclusive) * nextFloat01(rng)
}

/** Unbiased uniform integer in [0, boundExclusive) via rejection sampling. */
export function nextIntBelow(rng: Rng, boundExclusive: number): number {
  const bound = boundExclusive | 0
  if (bound <= 1) return 0
  // Reject the smallest (2^32 mod bound) outputs so the remainder is unbiased.
  const threshold = 4294967296 % bound
  let r = nextU32(rng)
  while (r < threshold) r = nextU32(rng)
  return r % bound
}

/** Unbiased uniform integer in [minInclusive, maxExclusive). */
export function nextIntRange(rng: Rng, minInclusive: number, maxExclusive: number): number {
  return minInclusive + nextIntBelow(rng, maxExclusive - minInclusive)
}

/** True with probability `pTrue`. */
export function nextBool(rng: Rng, pTrue: number): boolean {
  return nextFloat01(rng) < pTrue
}

/** Approximately N(mean, stdDev) via Irwin-Hall (sum of 12 uniforms − 6). Transcendental-free. */
export function nextGaussian(rng: Rng, mean: number, stdDev: number): number {
  let sum = 0
  for (let i = 0; i < 12; i++) sum += nextFloat01(rng)
  return mean + stdDev * (sum - 6)
}

/** Uniformly distributed unit vector via rejection sampling in the unit disc. */
export function nextUnitVector(rng: Rng): readonly [x: number, y: number] {
  for (;;) {
    const x = nextFloatRange(rng, -1, 1)
    const y = nextFloatRange(rng, -1, 1)
    const len2 = x * x + y * y
    if (len2 > 1e-9 && len2 <= 1) {
      const inv = 1 / Math.sqrt(len2)
      return [x * inv, y * inv]
    }
  }
}

/** Allocation-free unit vector: writes (x, y) into out[i], out[i + 1]. */
export function nextUnitVectorInto(rng: Rng, out: Float64Array, i: number): void {
  for (;;) {
    const x = nextFloatRange(rng, -1, 1)
    const y = nextFloatRange(rng, -1, 1)
    const len2 = x * x + y * y
    if (len2 > 1e-9 && len2 <= 1) {
      const inv = 1 / Math.sqrt(len2)
      out[i] = x * inv
      out[i + 1] = y * inv
      return
    }
  }
}

/**
 * A reproducible, independent sub-stream derived purely from (parentState, label).
 * Does NOT mutate the parent — splitting is a pure function.
 */
export function splitRng(rng: Rng, streamLabel: number): Rng {
  const seed =
    ((BigInt(rng.s0 >>> 0) |
      (BigInt(rng.s1 >>> 0) << 16n) |
      (BigInt(rng.s2 >>> 0) << 32n) |
      (BigInt(rng.s3 >>> 0) << 48n)) ^
      (BigInt(streamLabel >>> 0) * GOLDEN_GAMMA)) &
    MASK_64
  return makeRng(seed)
}

/** In-place Fisher-Yates shuffle using the seeded generator. */
export function shuffleInPlace<T>(rng: Rng, arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = nextIntBelow(rng, i + 1)
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
}

/** Write 4 × u32 state into a DataView (little-endian). Returns the next offset. */
export function writeRngState(rng: Rng, view: DataView, byteOffset: number): number {
  view.setUint32(byteOffset, rng.s0 >>> 0, true)
  view.setUint32(byteOffset + 4, rng.s1 >>> 0, true)
  view.setUint32(byteOffset + 8, rng.s2 >>> 0, true)
  view.setUint32(byteOffset + 12, rng.s3 >>> 0, true)
  return byteOffset + RNG_STATE_BYTES
}

/** Read 4 × u32 state from a DataView (little-endian). */
export function readRngState(view: DataView, byteOffset: number): Rng {
  return {
    s0: view.getUint32(byteOffset, true),
    s1: view.getUint32(byteOffset + 4, true),
    s2: view.getUint32(byteOffset + 8, true),
    s3: view.getUint32(byteOffset + 12, true),
  }
}
