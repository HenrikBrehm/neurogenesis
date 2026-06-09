/**
 * creatures/layout — the fixed neural I/O contract shared by genome, brain and senses.
 *
 * The network topology is fixed (inputs → recurrent hidden layer → outputs); only the
 * weights and a few body genes evolve. Keeping the topology fixed makes the forward
 * pass trivially bit-deterministic and the brain inspector (USP #3) clean to render.
 * Changing any of these counts changes the genome layout and must bump SNAPSHOT_VERSION.
 */

/** Sensory input vector layout (length SENSE_COUNT). */
export const SENSE = {
  Bias: 0,
  EnergyNorm: 1,
  AgeNorm: 2,
  SpeedNorm: 3,
  FoodDot: 4,
  FoodInvDist: 5,
  FoodLateral: 6,
  PreyDot: 7,
  PreyInvDist: 8,
  ThreatDot: 9,
  ThreatInvDist: 10,
  Proximity: 11,
  Oscillator: 12,
} as const
export const SENSE_COUNT = 13

/** Action / output vector layout (length ACTION_COUNT). */
export const ACTION = {
  Thrust: 0,
  Turn: 1,
} as const
export const ACTION_COUNT = 2

/** Body gene layout inside a genome block (the first BODY_GENE_COUNT scalars). */
export const BODY = {
  Diet: 0, // >= 0.5 → carnivore
  MaxSpeed: 1, // factor on config.maxSpeed
  TurnRate: 2, // factor on config.maxTurnPerTick
  Size: 3, // affects metabolism / interaction radius
  Vision: 4, // factor on config.visionRange
  Hue: 5, // render colour only (still heritable)
} as const
export const BODY_GENE_COUNT = 6

/** Number of evolvable connection weights + biases for a given hidden-layer size. */
export function weightCount(hidden: number): number {
  return (
    hidden * SENSE_COUNT + // input → hidden
    hidden * hidden + // hidden → hidden (recurrent)
    ACTION_COUNT * hidden + // hidden → output
    hidden + // hidden biases
    ACTION_COUNT // output biases
  )
}

/** Float64 count of one creature's genome block (body genes + weights). */
export function genomeStrideFor(hidden: number): number {
  return BODY_GENE_COUNT + weightCount(hidden)
}

/** Float64 count of one creature's recurrent brain state (hidden activations). */
export function brainStrideFor(hidden: number): number {
  return hidden
}

/** Offsets of the weight sections within a genome block, after the body genes. */
export function weightSections(hidden: number): {
  inputW: number
  recW: number
  outW: number
  hiddenBias: number
  outBias: number
} {
  const inputW = BODY_GENE_COUNT
  const recW = inputW + hidden * SENSE_COUNT
  const outW = recW + hidden * hidden
  const hiddenBias = outW + ACTION_COUNT * hidden
  const outBias = hiddenBias + hidden
  return { inputW, recW, outW, hiddenBias, outBias }
}
