import { describe, expect, it } from 'vitest'
import {
  advanceByRealTime,
  advanceByTicks,
  FIXED_DT_SECONDS,
  makeRealtimePump,
  makeSimClock,
  MAX_CATCHUP_TICKS_PER_FRAME,
  readClockState,
  TICKS_PER_SECOND,
  writeClockState,
} from './sim-clock'

describe('sim-clock', () => {
  it('uses a fixed 60 Hz timestep', () => {
    expect(TICKS_PER_SECOND).toBe(60)
    expect(FIXED_DT_SECONDS).toBe(1 / 60)
  })

  it('advanceByTicks passes FIXED_DT and contiguous tick indices', () => {
    const clock = makeSimClock()
    const seen: number[] = []
    advanceByTicks(clock, 5, (tick, dt) => {
      seen.push(tick)
      expect(dt).toBe(FIXED_DT_SECONDS)
    })
    expect(seen).toEqual([0, 1, 2, 3, 4])
    expect(clock.tick).toBe(5)
  })

  it('is frame-rate independent: jittery and smooth frames run the same ticks', () => {
    const dt = FIXED_DT_SECONDS
    const smooth = makeSimClock()
    let smoothTicks = 0
    for (let i = 0; i < 120; i++) advanceByRealTime(smooth, dt, () => (smoothTicks += 1))

    const jitter = makeSimClock()
    let jitterTicks = 0
    const pattern = [3, 1, 4, 2, 1, 4, 3, 2] // each ≤ 4, below the catch-up cap → no clamping
    let delivered = 0
    let idx = 0
    while (delivered < 120) {
      const n = Math.min(pattern[idx % pattern.length], 120 - delivered)
      advanceByRealTime(jitter, n * dt, () => (jitterTicks += 1))
      delivered += n
      idx += 1
    }

    expect(smoothTicks).toBe(120)
    expect(jitterTicks).toBe(120)
    expect(jitter.tick).toBe(smooth.tick)
  })

  it('clamps catch-up to avoid a spiral of death', () => {
    const clock = makeSimClock()
    let ran = 0
    const n = advanceByRealTime(clock, 5, () => (ran += 1)) // 5 s ≈ 300 ticks of backlog
    expect(n).toBe(MAX_CATCHUP_TICKS_PER_FRAME)
    expect(ran).toBe(MAX_CATCHUP_TICKS_PER_FRAME)
  })

  it('drives ticks through an injected scheduler (no real timers)', () => {
    const clock = makeSimClock()
    let nowMs = 0
    const queue: Array<() => void> = []
    let ticks = 0
    const pump = makeRealtimePump({
      clock,
      step: () => (ticks += 1),
      now: () => nowMs,
      schedule: (cb) => queue.push(cb),
      cancel: () => (queue.length = 0),
      speedMultiplier: () => 1,
    })
    pump.start()
    expect(pump.isRunning).toBe(true)
    for (let i = 0; i < 12; i++) {
      nowMs += 1000 / 60
      const cb = queue.shift()
      if (cb) cb()
    }
    expect(ticks).toBeGreaterThanOrEqual(10)
    pump.stop()
    expect(pump.isRunning).toBe(false)
  })

  it('round-trips clock state', () => {
    const clock = makeSimClock()
    advanceByTicks(clock, 1234, () => {})
    clock.accumulatorSeconds = 0.005
    const view = new DataView(new ArrayBuffer(12))
    writeClockState(clock, view, 0)
    const restored = readClockState(view, 0)
    expect(restored.tick).toBe(1234)
    expect(restored.accumulatorSeconds).toBeCloseTo(0.005)
    expect(restored.fixedDtSeconds).toBe(FIXED_DT_SECONDS)
  })
})
