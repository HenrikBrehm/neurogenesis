'use client'

import type { ReactNode } from 'react'
import { fastSigmoid, fastTanh } from '../sim/creatures/brain'
import { ACTION, ACTION_COUNT, SENSE_COUNT } from '../sim/creatures/layout'
import { useSimStore } from './store'

const SENSE_NAMES = [
  'bias',
  'energy',
  'age',
  'speed',
  'food·',
  'food→',
  'food↔',
  'prey·',
  'prey→',
  'threat·',
  'threat→',
  'crowd',
  'osc',
]
const ACTION_NAMES = ['thrust', 'turn']

function activationColor(v: number): string {
  const t = Math.max(-1, Math.min(1, v))
  return t >= 0 ? `rgba(34,211,238,${0.12 + 0.88 * t})` : `rgba(248,113,113,${0.12 + 0.88 * -t})`
}

function Bar({ label, v, color }: { label: string; v: number; color: string }) {
  const pct = Math.round(((Math.max(-1, Math.min(1, v)) + 1) / 2) * 100)
  return (
    <div className="bar">
      <span className="bar__lbl">{label}</span>
      <div className="bar__track">
        <div className="bar__fill" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="bar__num">{v.toFixed(2)}</span>
    </div>
  )
}

export function Inspector() {
  const inspect = useSimStore((s) => s.inspect)
  const ablation = useSimStore((s) => s.ablation)
  const toggleAblation = useSimStore((s) => s.toggleAblation)
  const clearSelection = useSimStore((s) => s.clearSelection)

  if (!inspect || !inspect.found) {
    return (
      <div className="panel">
        <div className="panel__title">Brain inspector</div>
        <div className="muted">
          Click a creature to inspect its neural net — live activations, weighted connections, and
          per-neuron ablation.
        </div>
      </div>
    )
  }

  const hidden = inspect.hidden
  const ablated = new Float32Array(ACTION_COUNT)
  for (let o = 0; o < ACTION_COUNT; o++) {
    let sum = inspect.outputBias[o]
    for (let j = 0; j < hidden; j++) {
      const a = ablation[j] ? 0 : inspect.hiddenAct[j]
      sum += inspect.outputW[o * hidden + j] * a
    }
    ablated[o] = o === ACTION.Thrust ? fastSigmoid(sum) : fastTanh(sum)
  }

  const W = 300
  const H = Math.max(220, SENSE_COUNT * 17 + 24)
  const colX = [34, W / 2, W - 40]
  const inY = (i: number): number => 18 + i * ((H - 36) / (SENSE_COUNT - 1))
  const hidY = (j: number): number => 18 + j * ((H - 36) / Math.max(1, hidden - 1))
  const outY = (o: number): number => H / 2 + (o - (ACTION_COUNT - 1) / 2) * 44

  const edges: ReactNode[] = []
  for (let j = 0; j < hidden; j++) {
    for (let i = 0; i < SENSE_COUNT; i++) {
      const w = inspect.inputW[j * SENSE_COUNT + i]
      if (Math.abs(w) < 0.5) continue
      edges.push(
        <line
          key={`ih-${j}-${i}`}
          x1={colX[0]}
          y1={inY(i)}
          x2={colX[1]}
          y2={hidY(j)}
          stroke={w > 0 ? '#22d3ee' : '#f87171'}
          strokeOpacity={Math.min(0.5, Math.abs(w) / 8)}
          strokeWidth={Math.min(2, Math.abs(w) / 4)}
        />,
      )
    }
  }
  for (let o = 0; o < ACTION_COUNT; o++) {
    for (let j = 0; j < hidden; j++) {
      const w = inspect.outputW[o * hidden + j]
      if (Math.abs(w) < 0.5) continue
      edges.push(
        <line
          key={`ho-${o}-${j}`}
          x1={colX[1]}
          y1={hidY(j)}
          x2={colX[2]}
          y2={outY(o)}
          stroke={w > 0 ? '#22d3ee' : '#f87171'}
          strokeOpacity={Math.min(0.6, Math.abs(w) / 8)}
          strokeWidth={Math.min(2.5, Math.abs(w) / 4)}
        />,
      )
    }
  }

  return (
    <div className="panel">
      <div className="panel__title">
        Brain inspector
        <button className="btn btn--ghost" onClick={clearSelection}>
          ✕
        </button>
      </div>
      <div className="insp__meta">
        <span className={inspect.species === 1 ? 'tag tag--carn' : 'tag tag--herb'}>
          {inspect.species === 1 ? 'Carnivore' : 'Herbivore'}
        </span>
        <span>gen {inspect.generation}</span>
        <span>energy {inspect.energy.toFixed(0)}</span>
        <span>age {inspect.age}</span>
      </div>
      <svg
        className="brain"
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label="brain graph"
      >
        {edges}
        {Array.from({ length: SENSE_COUNT }).map((_, i) => (
          <g key={`in-${i}`}>
            <circle
              cx={colX[0]}
              cy={inY(i)}
              r={4.5}
              fill={activationColor(inspect.senses[i])}
              stroke="#1e2a3a"
            />
            <text x={colX[0] - 8} y={inY(i) + 3} textAnchor="end" className="brain__lbl">
              {SENSE_NAMES[i]}
            </text>
          </g>
        ))}
        {Array.from({ length: hidden }).map((_, j) => (
          <g key={`hid-${j}`} onClick={() => toggleAblation(j)} style={{ cursor: 'pointer' }}>
            <circle
              cx={colX[1]}
              cy={hidY(j)}
              r={8}
              fill={ablation[j] ? '#0c121b' : activationColor(inspect.hiddenAct[j])}
              stroke={ablation[j] ? '#f87171' : '#1e2a3a'}
              strokeWidth={ablation[j] ? 2 : 1}
            />
            {ablation[j] && (
              <text x={colX[1]} y={hidY(j) + 3} textAnchor="middle" className="brain__lbl">
                ✕
              </text>
            )}
          </g>
        ))}
        {Array.from({ length: ACTION_COUNT }).map((_, o) => (
          <g key={`out-${o}`}>
            <circle
              cx={colX[2]}
              cy={outY(o)}
              r={6}
              fill={activationColor(inspect.outputs[o])}
              stroke="#1e2a3a"
            />
            <text x={colX[2] + 8} y={outY(o) + 3} className="brain__lbl">
              {ACTION_NAMES[o]}
            </text>
          </g>
        ))}
      </svg>
      <div className="insp__ablation">
        <div className="muted">
          Click a hidden neuron to mute it — compare live vs ablated output:
        </div>
        {ACTION_NAMES.map((name, o) => (
          <div key={name} className="insp__cmp">
            <div className="insp__cmp-name">{name}</div>
            <Bar label="live" v={inspect.outputs[o]} color="#22d3ee" />
            <Bar label="ablated" v={ablated[o]} color="#e879f9" />
          </div>
        ))}
      </div>
    </div>
  )
}
