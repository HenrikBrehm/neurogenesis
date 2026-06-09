/**
 * share/url — encode a world's (seed + config) into a compact, URL-safe string and back.
 *
 * A fresh world is fully described by its seed + config (USP #1: forkable worlds), so a
 * shared link carries only those bytes — no full snapshot needed. Decoding rebuilds the
 * bit-identical world. base64url is implemented here (no Buffer/btoa) so it works the
 * same in the browser, a worker, and Node.
 */

import {
  type CompactSeedShare,
  deserializeSeedShare,
  serializeSeedShare,
} from '../core/serialization'
import type { SimConfig } from '../types'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

const REV = (() => {
  const t = new Int16Array(128)
  t.fill(-1)
  for (let i = 0; i < ALPHABET.length; i++) t[ALPHABET.charCodeAt(i)] = i
  return t
})()

/** Encode bytes as unpadded base64url. */
export function encodeBase64Url(bytes: Uint8Array): string {
  let out = ''
  let i = 0
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]
    out +=
      ALPHABET[(n >> 18) & 63] +
      ALPHABET[(n >> 12) & 63] +
      ALPHABET[(n >> 6) & 63] +
      ALPHABET[n & 63]
  }
  const rem = bytes.length - i
  if (rem === 1) {
    const n = bytes[i] << 16
    out += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63]
  } else if (rem === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8)
    out += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63] + ALPHABET[(n >> 6) & 63]
  }
  return out
}

/** Decode an unpadded base64url string back to bytes. */
export function decodeBase64Url(str: string): Uint8Array {
  const len = str.length
  const out: number[] = []
  let i = 0
  for (; i + 3 < len; i += 4) {
    const a = REV[str.charCodeAt(i)]
    const b = REV[str.charCodeAt(i + 1)]
    const c = REV[str.charCodeAt(i + 2)]
    const d = REV[str.charCodeAt(i + 3)]
    const n = (a << 18) | (b << 12) | (c << 6) | d
    out.push((n >> 16) & 255, (n >> 8) & 255, n & 255)
  }
  const rem = len - i
  if (rem === 2) {
    const a = REV[str.charCodeAt(i)]
    const b = REV[str.charCodeAt(i + 1)]
    const n = (a << 18) | (b << 12)
    out.push((n >> 16) & 255)
  } else if (rem === 3) {
    const a = REV[str.charCodeAt(i)]
    const b = REV[str.charCodeAt(i + 1)]
    const c = REV[str.charCodeAt(i + 2)]
    const n = (a << 18) | (b << 12) | (c << 6)
    out.push((n >> 16) & 255, (n >> 8) & 255)
  }
  return Uint8Array.from(out)
}

/** Encode (seed + config) as a compact base64url share token. */
export function encodeShare(seed: bigint, config: SimConfig): string {
  return encodeBase64Url(serializeSeedShare({ seed, config }))
}

/** Decode a share token back into seed + config. Throws on malformed input. */
export function decodeShare(token: string): CompactSeedShare {
  return deserializeSeedShare(decodeBase64Url(token))
}

/** URL hash parameter name carrying the share token (e.g. `#w=...`). */
export const SHARE_PARAM = 'w'

/** Build the location-hash fragment that encodes a forkable world. */
export function buildShareHash(seed: bigint, config: SimConfig): string {
  return `#${SHARE_PARAM}=${encodeShare(seed, config)}`
}

/** Parse a location hash (with or without leading '#'); returns null if absent/invalid. */
export function parseShareHash(hash: string): CompactSeedShare | null {
  const h = hash.startsWith('#') ? hash.slice(1) : hash
  const params = new URLSearchParams(h)
  const token = params.get(SHARE_PARAM)
  if (!token) return null
  try {
    return decodeShare(token)
  } catch {
    return null
  }
}
