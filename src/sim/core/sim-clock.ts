/**
 * core/sim-clock — deterministic fixed-timestep driver.
 *
 * The sim advances in fixed, integer-counted ticks of a constant dt. Wall-clock
 * time only decides HOW MANY whole ticks to run; the StepFn ALWAYS receives the
 * constant FIXED_DT_SECONDS, never a measured frame delta. This is the core
 * invariant that makes a 1×, a 4×, and a headless run of the same tick count
 * bit-identical.
 *
 * The pump injects now()/schedule()/cancel() so this module contains zero direct
 * references to performance.now / requestAnimationFrame and stays headless-runnable.
 */

export const TICKS_PER_SECOND = 60
export const FIXED_DT_SECONDS = 1 / TICKS_PER_SECOND
export const MAX_CATCHUP_TICKS_PER_FRAME = 5
/** Serialized clock state: u32 tick + f64 accumulator. */
export const CLOCK_STATE_BYTES = 12

export type StepFn = (tick: number, dtSeconds: number) => void

export interface SimClock {
  tick: number
  accumulatorSeconds: number
  readonly fixedDtSeconds: number
}

export function makeSimClock(): SimClock {
  return { tick: 0, accumulatorSeconds: 0, fixedDtSeconds: FIXED_DT_SECONDS }
}

/**
 * Run exactly `ticks` steps. The StepFn receives the CURRENT tick index being
 * computed (pre-increment), then clock.tick becomes that + 1. Never clamped —
 * used for headless and fast-forward runs.
 */
export function advanceByTicks(clock: SimClock, ticks: number, step: StepFn): void {
  for (let i = 0; i < ticks; i++) {
    step(clock.tick, clock.fixedDtSeconds)
    clock.tick += 1
  }
}

/**
 * Real-time mode: accumulate `frameSeconds` and run as many whole fixed ticks as
 * fit, clamped to MAX_CATCHUP_TICKS_PER_FRAME to avoid a spiral of death. Excess
 * accumulated time beyond the cap is discarded (the sim visibly slows rather than
 * freezing, and never injects phantom ticks). Returns the number of ticks run.
 */
export function advanceByRealTime(clock: SimClock, frameSeconds: number, step: StepFn): number {
  clock.accumulatorSeconds += frameSeconds
  let ran = 0
  while (clock.accumulatorSeconds >= clock.fixedDtSeconds && ran < MAX_CATCHUP_TICKS_PER_FRAME) {
    step(clock.tick, clock.fixedDtSeconds)
    clock.tick += 1
    clock.accumulatorSeconds -= clock.fixedDtSeconds
    ran += 1
  }
  if (clock.accumulatorSeconds > clock.fixedDtSeconds) {
    // Hit the catch-up cap: discard whole-tick backlog, keep sub-tick remainder.
    clock.accumulatorSeconds = clock.accumulatorSeconds % clock.fixedDtSeconds
  }
  return ran
}

/** Fractional progress toward the next tick, for render interpolation. */
export function interpolationAlpha(clock: SimClock): number {
  return clock.accumulatorSeconds / clock.fixedDtSeconds
}

export function writeClockState(clock: SimClock, view: DataView, byteOffset: number): number {
  view.setUint32(byteOffset, clock.tick >>> 0, true)
  view.setFloat64(byteOffset + 4, clock.accumulatorSeconds, true)
  return byteOffset + CLOCK_STATE_BYTES
}

export function readClockState(view: DataView, byteOffset: number): SimClock {
  return {
    tick: view.getUint32(byteOffset, true),
    accumulatorSeconds: view.getFloat64(byteOffset + 4, true),
    fixedDtSeconds: FIXED_DT_SECONDS,
  }
}

export interface RealtimePump {
  start(): void
  stop(): void
  readonly isRunning: boolean
}

export interface RealtimePumpOptions {
  clock: SimClock
  step: StepFn
  onAfterFrame?: (clock: SimClock) => void
  /** Monotonic clock in milliseconds (e.g. performance.now). */
  now: () => number
  /** Schedule the next frame (e.g. requestAnimationFrame). */
  schedule: (cb: () => void) => void
  /** Cancel a pending scheduled frame. */
  cancel: () => void
  /** Current speed multiplier (e.g. 0.5, 1, 2, 4); scales ticks, never dt. */
  speedMultiplier: () => number
}

/**
 * A self-rescheduling real-time pump built entirely from injected dependencies,
 * so it is fully testable with a fake scheduler and contains no real timers.
 */
export function makeRealtimePump(opts: RealtimePumpOptions): RealtimePump {
  let running = false
  let lastNowMs = 0

  const loop = (): void => {
    if (!running) return
    const nowMs = opts.now()
    const frameSeconds = ((nowMs - lastNowMs) / 1000) * opts.speedMultiplier()
    lastNowMs = nowMs
    advanceByRealTime(opts.clock, frameSeconds, opts.step)
    opts.onAfterFrame?.(opts.clock)
    opts.schedule(loop)
  }

  return {
    start(): void {
      if (running) return
      running = true
      lastNowMs = opts.now()
      opts.schedule(loop)
    },
    stop(): void {
      running = false
      opts.cancel()
    },
    get isRunning(): boolean {
      return running
    },
  }
}
