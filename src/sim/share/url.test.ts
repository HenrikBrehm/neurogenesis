import { describe, expect, it } from 'vitest'
import { makeConfig } from '../config'
import { worldHashHex } from '../core/serialization'
import { makeWorld } from '../world'
import {
  buildShareHash,
  decodeBase64Url,
  decodeShare,
  encodeBase64Url,
  encodeShare,
  parseShareHash,
} from './url'

describe('share/url', () => {
  it('base64url round-trips arbitrary byte lengths', () => {
    for (const len of [0, 1, 2, 3, 4, 5, 17, 64, 255]) {
      const bytes = new Uint8Array(len)
      for (let i = 0; i < len; i++) bytes[i] = (i * 73 + 13) & 255
      const enc = encodeBase64Url(bytes)
      expect(/^[A-Za-z0-9_-]*$/.test(enc)).toBe(true)
      expect([...decodeBase64Url(enc)]).toEqual([...bytes])
    }
  })

  it('encodeShare -> decodeShare reproduces the identical fresh world (URL fork)', () => {
    const cfg = makeConfig({ worldWidth: 800, initialPopulation: 60, maxPopulation: 400 })
    const token = encodeShare(0xabcdef12n, cfg)
    expect(token.length).toBeLessThan(400)
    const decoded = decodeShare(token)
    expect(decoded.seed).toBe(0xabcdef12n)
    const fromShare = makeWorld(decoded.seed, decoded.config)
    const direct = makeWorld(0xabcdef12n, cfg)
    expect(worldHashHex(fromShare)).toBe(worldHashHex(direct))
  })

  it('parses a share hash and rejects malformed input', () => {
    const cfg = makeConfig({})
    const hash = buildShareHash(123n, cfg)
    expect(hash.startsWith('#w=')).toBe(true)
    const parsed = parseShareHash(hash)
    expect(parsed).not.toBeNull()
    expect(parsed?.seed).toBe(123n)
    expect(parseShareHash('#x=nope')).toBeNull()
    expect(parseShareHash('')).toBeNull()
  })
})
