/**
 * world/vec — minimal 2D vector helpers for a toroidal (wrap-around) world.
 *
 * Everything here is pure arithmetic (+ − × ÷ sqrt, plus the IEEE-754-deterministic
 * Math.round used for wrapping). No trig — headings are unit vectors and angular
 * relationships are expressed via dot products.
 */

/** Wrap a coordinate into [0, size). */
export function wrapCoord(v: number, size: number): number {
  let r = v % size
  if (r < 0) r += size
  return r
}

/** Shortest signed delta between two points on a wrapped axis of length `size`. */
export function wrapDelta(delta: number, size: number): number {
  return delta - size * Math.round(delta / size)
}

/** Squared toroidal distance between (ax, ay) and (bx, by). */
export function toroidalDist2(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  width: number,
  height: number,
): number {
  const dx = wrapDelta(bx - ax, width)
  const dy = wrapDelta(by - ay, height)
  return dx * dx + dy * dy
}

export function length(x: number, y: number): number {
  return Math.sqrt(x * x + y * y)
}

export function dot(ax: number, ay: number, bx: number, by: number): number {
  return ax * bx + ay * by
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}
