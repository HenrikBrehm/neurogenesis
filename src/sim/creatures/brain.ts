/**
 * creatures/brain — hand-written deterministic neural net (feedforward + recurrent).
 *
 * Fixed topology: SENSE_COUNT inputs → `hidden` recurrent neurons → ACTION_COUNT outputs.
 * The forward pass reads weights from a creature's genome block and the previous tick's
 * hidden activations (recurrent memory), writes outputs, then commits the new hidden
 * activations back. It is allocation-free (all buffers are caller-owned) and uses only
 * pure-arithmetic activations (no sin/cos/exp/tanh), so it is bit-identical across runs
 * and engines. A per-neuron mute mask powers the inspector's ablation feature.
 */

import { ACTION, ACTION_COUNT, BODY_GENE_COUNT, SENSE_COUNT, weightSections } from './layout'

/** Pure-arithmetic sigmoid in (0, 1). */
export function fastSigmoid(x: number): number {
  return 0.5 + 0.5 * (x / (1 + Math.abs(x)))
}

/** Pure-arithmetic tanh-like squash in [-1, 1]. */
export function fastTanh(x: number): number {
  const v = x / (1 + Math.abs(x))
  return v < -1 ? -1 : v > 1 ? 1 : v
}

/**
 * One deterministic forward pass for the creature whose genome block starts at `gBase`
 * and whose hidden state lives at statePool[sBase, sBase + hidden).
 *
 * @param scratch length-`hidden` scratch buffer for the new activations (caller-owned)
 * @param muted   optional length-`hidden` mute mask (inspector ablation); null in the sim
 */
export function brainForward(
  genomePool: Float64Array,
  gBase: number,
  statePool: Float64Array,
  sBase: number,
  hidden: number,
  inputs: Float64Array,
  outputs: Float64Array,
  scratch: Float64Array,
  muted: Uint8Array | null,
): void {
  const sec = weightSections(hidden)
  const inputWBase = gBase + sec.inputW
  const recWBase = gBase + sec.recW
  const outWBase = gBase + sec.outW
  const hBiasBase = gBase + sec.hiddenBias
  const oBiasBase = gBase + sec.outBias

  for (let j = 0; j < hidden; j++) {
    let sum = genomePool[hBiasBase + j]
    const iwRow = inputWBase + j * SENSE_COUNT
    for (let i = 0; i < SENSE_COUNT; i++) sum += genomePool[iwRow + i] * inputs[i]
    const rwRow = recWBase + j * hidden
    for (let k = 0; k < hidden; k++) sum += genomePool[rwRow + k] * statePool[sBase + k]
    let a = fastTanh(sum)
    if (muted !== null && muted[j]) a = 0
    scratch[j] = a
  }

  for (let o = 0; o < ACTION_COUNT; o++) {
    let sum = genomePool[oBiasBase + o]
    const owRow = outWBase + o * hidden
    for (let j = 0; j < hidden; j++) sum += genomePool[owRow + j] * scratch[j]
    // Thrust is gated to [0, 1]; turn is signed [-1, 1].
    outputs[o] = o === ACTION.Thrust ? fastSigmoid(sum) : fastTanh(sum)
  }

  for (let j = 0; j < hidden; j++) statePool[sBase + j] = scratch[j]
}

/**
 * Inspector helper: read a creature's hidden activations without mutating sim state.
 * Returns a copy so the UI can hold it across ticks.
 */
export function readHiddenActivations(
  statePool: Float64Array,
  sBase: number,
  hidden: number,
): Float64Array {
  return statePool.slice(sBase, sBase + hidden)
}

/** First weight index (within a genome block) of the input→hidden matrix. */
export function inputWeightBase(): number {
  return BODY_GENE_COUNT
}
