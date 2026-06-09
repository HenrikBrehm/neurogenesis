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
