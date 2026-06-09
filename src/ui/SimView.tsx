'use client'

import { type MouseEvent as ReactMouseEvent, useEffect, useRef } from 'react'
import { Renderer } from '../render/renderer'
import type { FrameMessage, WorkerEvent } from '../worker/protocol'
import { APP_CONFIG } from './appConfig'
import { randomSeedHex, useSimStore } from './store'

/** Owns the sim worker + the canvas render loop; rendering is decoupled from the sim. */
export function SimView() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const frameRef = useRef<FrameMessage | null>(null)
  const rendererRef = useRef<Renderer>(new Renderer())

  useEffect(() => {
    const worker = new Worker(new URL('../worker/sim.worker.ts', import.meta.url), {
      type: 'module',
    })
    useSimStore.getState().attach(worker)

    let lastStatsAt = 0
    worker.onmessage = (ev: MessageEvent<WorkerEvent>): void => {
      const msg = ev.data
      const s = useSimStore.getState()
      if (msg.type === 'frame') {
        frameRef.current = msg
        const now = performance.now()
        if (now - lastStatsAt > 200) {
          lastStatsAt = now
          s.setStats({
            tick: msg.tick,
            population: msg.population,
            herbivores: msg.herbivores,
            carnivores: msg.carnivores,
            foodCount: msg.foodCount,
          })
        }
      } else if (msg.type === 'stats') {
        s.setHistory(msg.history)
      } else if (msg.type === 'inspect') {
        s.setInspect(msg)
      } else if (msg.type === 'ready') {
        s.onReady(msg.seedHex)
      }
    }

    const params = new URLSearchParams(window.location.hash.slice(1))
    const token = params.get('w')
    if (token) {
      worker.postMessage({ type: 'loadShare', token })
    } else {
      worker.postMessage({ type: 'init', seedHex: randomSeedHex(), config: APP_CONFIG })
    }
    worker.postMessage({ type: 'play' })
    useSimStore.setState({ playing: true })

    let raf = 0
    let frames = 0
    let fpsAt = performance.now()
    const render = (): void => {
      const canvas = canvasRef.current
      const frame = frameRef.current
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const w = Math.floor(canvas.clientWidth * dpr)
        const h = Math.floor(canvas.clientHeight * dpr)
        if (w > 0 && h > 0 && (canvas.width !== w || canvas.height !== h)) {
          canvas.width = w
          canvas.height = h
        }
        const ctx = canvas.getContext('2d')
        if (ctx && frame) {
          rendererRef.current.draw(
            ctx,
            canvas.width,
            canvas.height,
            frame,
            useSimStore.getState().selectedId,
          )
        }
      }
      frames += 1
      const now = performance.now()
      if (now - fpsAt >= 500) {
        useSimStore.getState().setFps(Math.round((frames * 1000) / (now - fpsAt)))
        frames = 0
        fpsAt = now
      }
      raf = requestAnimationFrame(render)
    }
    raf = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(raf)
      worker.terminate()
    }
  }, [])

  const handleClick = (e: ReactMouseEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current
    const frame = frameRef.current
    if (!canvas || !frame) return
    const rect = canvas.getBoundingClientRect()
    const dpr = canvas.width / rect.width
    const cx = (e.clientX - rect.left) * dpr
    const cy = (e.clientY - rect.top) * dpr
    const id = rendererRef.current.pickCreature(canvas.width, canvas.height, cx, cy, frame)
    const store = useSimStore.getState()
    if (id >= 0) store.select(id)
    else store.clearSelection()
  }

  return (
    <canvas
      ref={canvasRef}
      className="stage__canvas"
      onClick={handleClick}
      data-testid="sim-canvas"
    />
  )
}
