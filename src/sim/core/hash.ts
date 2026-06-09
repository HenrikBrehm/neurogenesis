/**
 * FNV-1a 64-bit hash — deterministic, dependency-free, used for the canonical
 * "world hash" that the determinism gates compare across runs.
 *
 * BigInt is fine here: hashing only happens in tests / snapshots, never in the
 * per-tick hot path.
 */

const FNV_OFFSET_64 = 0xcbf29ce484222325n
const FNV_PRIME_64 = 0x100000001b3n
const MASK_64 = 0xffffffffffffffffn

/** FNV-1a 64-bit hash over a byte array. */
export function fnv1a64(bytes: Uint8Array): bigint {
  let hash = FNV_OFFSET_64
  for (let i = 0; i < bytes.length; i++) {
    hash ^= BigInt(bytes[i])
    hash = (hash * FNV_PRIME_64) & MASK_64
  }
  return hash
}

/** 16-char zero-padded lowercase hex of the 64-bit FNV-1a hash. */
export function hashToHex(bytes: Uint8Array): string {
  return fnv1a64(bytes).toString(16).padStart(16, '0')
}

/**
 * Fast 64-bit hash as a 16-char hex string: two independent 32-bit lanes mixed with
 * Math.imul (BigInt-free, so it stays cheap even over megabyte-scale world snapshots).
 * Used for the world hash, where throughput matters more than the exact FNV-1a-64 value.
 */
export function hash64Hex(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5 | 0
  let h2 = 0xc2b2ae35 | 0
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    h1 = Math.imul(h1 ^ b, 0x01000193)
    h2 = Math.imul(h2 ^ b, 0x85ebca77)
  }
  h1 = (h1 ^ (h1 >>> 16)) >>> 0
  h2 = (h2 ^ (h2 >>> 13)) >>> 0
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')
}
