/**
 * render/renderer — Canvas2D renderer for the creature world.
 *
 * Draws up to a few thousand creatures per frame by colour-bucketing them with a counting
 * sort (reused buffers) so `fillStyle` changes at most once per bucket instead of once per
 * creature — keeping rendering comfortably within the 60 FPS budget (GATE 4). Rendering is
 * driven by the main thread's own rAF loop and is fully decoupled from the sim worker.
 */

import { CREATURE_STRIDE, type FrameMessage } from '../worker/protocol'

const BG = '#0a0e14'
const HUE_BUCKETS = 24
const BUCKETS = HUE_BUCKETS * 2

function buildPalette(): string[] {
  const p: string[] = []
  for (let sp = 0; sp < 2; sp++) {
    for (let b = 0; b < HUE_BUCKETS; b++) {
      const t = b / HUE_BUCKETS
      // Herbivores: cyan → green; carnivores: magenta → red.
      const hue = sp === 0 ? 150 + t * 70 : 300 + t * 70
      p.push(`hsl(${hue | 0}, 82%, ${sp === 0 ? 58 : 62}%)`)
    }
  }
  return p
}

export class Renderer {
  private readonly palette = buildPalette()
  private order = new Int32Array(0)
  private readonly bucketStart = new Int32Array(BUCKETS + 1)
  private readonly bucketCount = new Int32Array(BUCKETS)
  private readonly cursor = new Int32Array(BUCKETS)

  draw(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    frame: FrameMessage,
    selectedId: number,
  ): void {
    ctx.fillStyle = BG
    ctx.fillRect(0, 0, vw, vh)

    const ww = frame.worldWidth
    const wh = frame.worldHeight
    const scale = Math.min(vw / ww, vh / wh)
    const ox = (vw - ww * scale) / 2
    const oy = (vh - wh * scale) / 2

    ctx.strokeStyle = '#1e2a3a'
    ctx.lineWidth = 1
    ctx.strokeRect(ox, oy, ww * scale, wh * scale)

    const food = frame.food
    ctx.fillStyle = 'rgba(52,211,153,0.55)'
    for (let i = 0; i < food.length; i += 2) {
      ctx.fillRect(ox + food[i] * scale, oy + food[i + 1] * scale, 1.6, 1.6)
    }

    const creatures = frame.creatures
    const n = frame.population
    if (this.order.length < n) this.order = new Int32Array(n)
    this.bucketCount.fill(0)
    for (let i = 0; i < n; i++) {
      const o = i * CREATURE_STRIDE
      const sp = creatures[o + 3] | 0
      const hb = Math.min(HUE_BUCKETS - 1, (creatures[o + 2] * HUE_BUCKETS) | 0)
      this.bucketCount[sp * HUE_BUCKETS + hb] += 1
    }
    let acc = 0
    for (let b = 0; b < BUCKETS; b++) {
      this.bucketStart[b] = acc
      this.cursor[b] = acc
      acc += this.bucketCount[b]
    }
    this.bucketStart[BUCKETS] = acc
    for (let i = 0; i < n; i++) {
      const o = i * CREATURE_STRIDE
      const sp = creatures[o + 3] | 0
      const hb = Math.min(HUE_BUCKETS - 1, (creatures[o + 2] * HUE_BUCKETS) | 0)
      const b = sp * HUE_BUCKETS + hb
      this.order[this.cursor[b]] = i
      this.cursor[b] += 1
    }
    for (let b = 0; b < BUCKETS; b++) {
      const start = this.bucketStart[b]
      const end = this.bucketStart[b + 1]
      if (start === end) continue
      ctx.fillStyle = this.palette[b]
      const base = b >= HUE_BUCKETS ? 4 : 3
      for (let k = start; k < end; k++) {
        const i = this.order[k]
        const o = i * CREATURE_STRIDE
        const s = base * (0.55 + 0.45 * creatures[o + 4])
        ctx.fillRect(ox + creatures[o] * scale - s / 2, oy + creatures[o + 1] * scale - s / 2, s, s)
      }
    }

    if (selectedId >= 0) {
      const ids = frame.ids
      for (let i = 0; i < n; i++) {
        if (ids[i] === selectedId) {
          const o = i * CREATURE_STRIDE
          ctx.strokeStyle = '#e879f9'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(ox + creatures[o] * scale, oy + creatures[o + 1] * scale, 9, 0, Math.PI * 2)
          ctx.stroke()
          break
        }
      }
    }
  }

  /** Map a canvas-space click to the id of the nearest creature (or -1 if none close). */
  pickCreature(vw: number, vh: number, cx: number, cy: number, frame: FrameMessage): number {
    const ww = frame.worldWidth
    const wh = frame.worldHeight
    const scale = Math.min(vw / ww, vh / wh)
    const ox = (vw - ww * scale) / 2
    const oy = (vh - wh * scale) / 2
    const creatures = frame.creatures
    const ids = frame.ids
    const n = frame.population
    let best = -1
    let bestD2 = 14 * 14
    for (let i = 0; i < n; i++) {
      const o = i * CREATURE_STRIDE
      const dx = ox + creatures[o] * scale - cx
      const dy = oy + creatures[o + 1] * scale - cy
      const d2 = dx * dx + dy * dy
      if (d2 < bestD2) {
        bestD2 = d2
        best = ids[i]
      }
    }
    return best
  }
}
