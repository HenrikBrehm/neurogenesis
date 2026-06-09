'use client'

import { useEffect, useRef } from 'react'
import { useSimStore } from './store'

function Sparkline({
  series,
  color,
  label,
  fmt,
}: {
  series: number[]
  color: string
  label: string
  fmt: (n: number) => string
}) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.floor(c.clientWidth * dpr)
    const h = Math.floor(c.clientHeight * dpr)
    if (w === 0 || h === 0) return
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    ctx.clearRect(0, 0, w, h)
    if (series.length < 2) return
    let min = Infinity
    let max = -Infinity
    for (const v of series) {
      if (v < min) min = v
      if (v > max) max = v
    }
    if (max - min < 1e-9) max = min + 1
    ctx.strokeStyle = color
    ctx.lineWidth = 1.5 * dpr
    ctx.beginPath()
    for (let i = 0; i < series.length; i++) {
      const x = (i / (series.length - 1)) * w
      const y = h - ((series[i] - min) / (max - min)) * (h * 0.86) - h * 0.07
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }, [series, color])

  const last = series.length ? series[series.length - 1] : 0
  return (
    <div className="spark">
      <div className="spark__head">
        <span className="spark__label">{label}</span>
        <span className="spark__val" style={{ color }}>
          {fmt(last)}
        </span>
      </div>
      <canvas ref={ref} className="spark__canvas" />
    </div>
  )
}

export function Telemetry() {
  const history = useSimStore((s) => s.history)
  return (
    <div className="panel">
      <div className="panel__title">
        Telemetry <span className="panel__sub">/ {history.length} generations</span>
      </div>
      {history.length < 2 ? (
        <div className="muted">Charts appear after the first generations…</div>
      ) : (
        <>
          <Sparkline
            series={history.map((g) => g.population)}
            color="#c9d6e4"
            label="Population"
            fmt={(n) => n.toFixed(0)}
          />
          <Sparkline
            series={history.map((g) => g.meanFitness)}
            color="#22d3ee"
            label="Mean fitness"
            fmt={(n) => n.toFixed(1)}
          />
          <Sparkline
            series={history.map((g) => g.behaviorDiversity)}
            color="#e879f9"
            label="Behaviour diversity"
            fmt={(n) => n.toFixed(3)}
          />
          <Sparkline
            series={history.map((g) => g.nicheCoverage)}
            color="#34d399"
            label="Niche coverage"
            fmt={(n) => `${(n * 100).toFixed(0)}%`}
          />
        </>
      )}
    </div>
  )
}
