import { toroidalDist2, wrapCoord } from './vec'

/**
 * world/space — uniform spatial hash grid for a toroidal world.
 *
 * Rebuilt each tick via an allocation-free counting sort (stable, so iteration
 * order is deterministic). Neighbour queries visit a window of cells around a
 * point, wrapping at the edges, and report entities within an exact toroidal
 * radius. All buffers are preallocated to `capacity`; no per-tick allocation.
 */
export class SpatialGrid {
  readonly cols: number
  readonly rows: number
  readonly cellSize: number
  readonly width: number
  readonly height: number
  private readonly cellCount: number
  private readonly cellStart: Int32Array
  private readonly counts: Int32Array
  private readonly cursor: Int32Array
  private readonly order: Int32Array
  private readonly cellOf: Int32Array

  constructor(width: number, height: number, cellSize: number, capacity: number) {
    this.width = width
    this.height = height
    this.cellSize = cellSize
    this.cols = Math.max(1, Math.floor(width / cellSize))
    this.rows = Math.max(1, Math.floor(height / cellSize))
    this.cellCount = this.cols * this.rows
    this.cellStart = new Int32Array(this.cellCount + 1)
    this.counts = new Int32Array(this.cellCount)
    this.cursor = new Int32Array(this.cellCount)
    this.order = new Int32Array(Math.max(1, capacity))
    this.cellOf = new Int32Array(Math.max(1, capacity))
  }

  private cellIndexFor(x: number, y: number): number {
    let cx = Math.floor(wrapCoord(x, this.width) / this.cellSize)
    let cy = Math.floor(wrapCoord(y, this.height) / this.cellSize)
    if (cx >= this.cols) cx = this.cols - 1
    if (cy >= this.rows) cy = this.rows - 1
    if (cx < 0) cx = 0
    if (cy < 0) cy = 0
    return cy * this.cols + cx
  }

  /** Rebuild the grid from the live prefix [0, count) of a SoA position pair. */
  rebuild(count: number, posX: Float64Array, posY: Float64Array): void {
    const { counts, cellStart, cursor, order, cellOf, cellCount } = this
    counts.fill(0)
    for (let i = 0; i < count; i++) {
      const ci = this.cellIndexFor(posX[i], posY[i])
      cellOf[i] = ci
      counts[ci]++
    }
    let acc = 0
    for (let c = 0; c < cellCount; c++) {
      cellStart[c] = acc
      cursor[c] = acc
      acc += counts[c]
    }
    cellStart[cellCount] = acc
    for (let i = 0; i < count; i++) {
      const ci = cellOf[i]
      order[cursor[ci]] = i
      cursor[ci]++
    }
  }

  /**
   * Closure-free neighbour query for the hot path: writes the indices of entities within
   * `radius` (toroidal) into `out` and returns the count (capped at out.length). The
   * caller recomputes distances as needed. Deterministic cell visitation order.
   */
  collectInRadius(
    x: number,
    y: number,
    radius: number,
    posX: Float64Array,
    posY: Float64Array,
    out: Int32Array,
  ): number {
    const { cols, rows, cellSize, cellStart, order, width, height } = this
    const radius2 = radius * radius
    const cap = out.length
    const cellRadius = Math.max(1, Math.ceil(radius / cellSize))
    const cx = Math.min(cols - 1, Math.floor(wrapCoord(x, width) / cellSize))
    const cy = Math.min(rows - 1, Math.floor(wrapCoord(y, height) / cellSize))
    const spanX = Math.min(cellRadius * 2 + 1, cols)
    const spanY = Math.min(cellRadius * 2 + 1, rows)
    let count = 0
    for (let oy = 0; oy < spanY; oy++) {
      let gy = (cy - cellRadius + oy) % rows
      if (gy < 0) gy += rows
      const rowBase = gy * cols
      for (let ox = 0; ox < spanX; ox++) {
        let gx = (cx - cellRadius + ox) % cols
        if (gx < 0) gx += cols
        const cell = rowBase + gx
        const end = cellStart[cell + 1]
        for (let k = cellStart[cell]; k < end; k++) {
          const j = order[k]
          const d2 = toroidalDist2(x, y, posX[j], posY[j], width, height)
          if (d2 <= radius2) {
            if (count >= cap) return count
            out[count] = j
            count += 1
          }
        }
      }
    }
    return count
  }

  /**
   * Invoke `fn(index, dist2)` for every entity whose toroidal distance to (x, y)
   * is within `radius`. Cells are visited in a deterministic order.
   */
  forEachInRadius(
    x: number,
    y: number,
    radius: number,
    posX: Float64Array,
    posY: Float64Array,
    fn: (index: number, dist2: number) => void,
  ): void {
    const { cols, rows, cellSize, cellStart, order, width, height } = this
    const radius2 = radius * radius
    const cellRadius = Math.max(1, Math.ceil(radius / cellSize))
    const cx = Math.min(cols - 1, Math.floor(wrapCoord(x, width) / cellSize))
    const cy = Math.min(rows - 1, Math.floor(wrapCoord(y, height) / cellSize))
    const spanX = Math.min(cellRadius * 2 + 1, cols)
    const spanY = Math.min(cellRadius * 2 + 1, rows)
    for (let oy = 0; oy < spanY; oy++) {
      let gy = (cy - cellRadius + oy) % rows
      if (gy < 0) gy += rows
      const rowBase = gy * cols
      for (let ox = 0; ox < spanX; ox++) {
        let gx = (cx - cellRadius + ox) % cols
        if (gx < 0) gx += cols
        const cell = rowBase + gx
        const end = cellStart[cell + 1]
        for (let k = cellStart[cell]; k < end; k++) {
          const j = order[k]
          const d2 = toroidalDist2(x, y, posX[j], posY[j], width, height)
          if (d2 <= radius2) fn(j, d2)
        }
      }
    }
  }
}
