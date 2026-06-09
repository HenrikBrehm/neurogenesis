import { describe, expect, it } from 'vitest'
import { fnv1a64, hashToHex } from './hash'

describe('fnv1a64', () => {
  it('returns the offset basis for empty input', () => {
    expect(fnv1a64(new Uint8Array())).toBe(0xcbf29ce484222325n)
  })

  it('matches the canonical FNV-1a-64 vector for "a"', () => {
    expect(fnv1a64(Uint8Array.from([0x61]))).toBe(0xaf63dc4c8601ec8cn)
  })

  it('is order sensitive', () => {
    const ab = fnv1a64(Uint8Array.from([0x61, 0x62]))
    const ba = fnv1a64(Uint8Array.from([0x62, 0x61]))
    expect(ab).not.toBe(ba)
  })

  it('hashToHex is 16 lowercase hex chars', () => {
    expect(hashToHex(Uint8Array.from([0x61]))).toBe('af63dc4c8601ec8c')
    expect(hashToHex(new Uint8Array())).toMatch(/^[0-9a-f]{16}$/)
  })
})
