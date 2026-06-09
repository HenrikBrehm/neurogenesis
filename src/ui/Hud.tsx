'use client'

import { encodeShare } from '../sim/share/url'
import { EVOLUTION_MODE, type EvolutionMode } from '../sim/types'
import { APP_CONFIG } from './appConfig'
import { useSimStore } from './store'

const MODES: ReadonlyArray<{ label: string; value: EvolutionMode }> = [
  { label: 'Natural', value: EVOLUTION_MODE.Natural },
  { label: 'Novelty', value: EVOLUTION_MODE.Novelty },
  { label: 'MAP-Elites', value: EVOLUTION_MODE.MapElites },
]
const SPEEDS = [0.5, 1, 2, 4]

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="stat">
      <span className="stat__label">{label}</span>
      <span
        className={`stat__value${accent ? ` stat__value--${accent}` : ''}`}
        data-testid={`stat-${label.toLowerCase()}`}
      >
        {value}
      </span>
    </div>
  )
}

export function Hud() {
  const playing = useSimStore((s) => s.playing)
  const speed = useSimStore((s) => s.speed)
  const mode = useSimStore((s) => s.mode)
  const stats = useSimStore((s) => s.stats)
  const fps = useSimStore((s) => s.fps)
  const seedHex = useSimStore((s) => s.seedHex)
  const togglePlay = useSimStore((s) => s.togglePlay)
  const setSpeed = useSimStore((s) => s.setSpeed)
  const setMode = useSimStore((s) => s.setMode)
  const reseed = useSimStore((s) => s.reseed)

  const share = (): void => {
    if (!seedHex) return
    const token = encodeShare(BigInt(`0x${seedHex}`), APP_CONFIG)
    window.history.replaceState(null, '', `#w=${token}`)
    void navigator.clipboard?.writeText(
      `${window.location.origin}${window.location.pathname}#w=${token}`,
    )
  }

  const fpsAccent = fps >= 55 ? 'green' : fps >= 30 ? 'amber' : 'red'

  return (
    <div className="hud">
      <div className="hud__title">
        NEURO<span className="hud__title-accent">GENESIS</span>
      </div>
      <div className="hud__row">
        <button className="btn btn--primary" onClick={togglePlay} data-testid="play-toggle">
          {playing ? '❚❚ Pause' : '▶ Play'}
        </button>
        <button className="btn" onClick={reseed}>
          ⟳ Reseed
        </button>
        <button className="btn" onClick={share}>
          ⇪ Share
        </button>
      </div>
      <div className="hud__group">
        <span className="hud__label">Speed</span>
        <div className="seg">
          {SPEEDS.map((s) => (
            <button
              key={s}
              className={`seg__btn${speed === s ? ' is-active' : ''}`}
              onClick={() => setSpeed(s)}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>
      <div className="hud__group">
        <span className="hud__label">Evolution</span>
        <div className="seg">
          {MODES.map((m) => (
            <button
              key={m.value}
              className={`seg__btn${mode === m.value ? ' is-active' : ''}`}
              onClick={() => setMode(m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="hud__stats">
        <Stat label="Tick" value={stats.tick.toLocaleString()} />
        <Stat label="Pop" value={String(stats.population)} />
        <Stat label="Herb" value={String(stats.herbivores)} accent="cyan" />
        <Stat label="Carn" value={String(stats.carnivores)} accent="magenta" />
        <Stat label="Food" value={String(stats.foodCount)} accent="green" />
        <Stat label="FPS" value={String(fps)} accent={fpsAccent} />
      </div>
      <div className="hud__seed">
        seed <code data-testid="seed">{seedHex || '…'}</code>
      </div>
    </div>
  )
}
