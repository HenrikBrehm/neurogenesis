# Contributing to NEUROGENESIS

Thanks for your interest! This project values **determinism above all** — please keep that
in mind when touching simulation code.

## Setup

```bash
npm ci
npm run dev      # http://localhost:3000
```

## Before you push

```bash
npm run typecheck
npm run lint
npm run test       # unit + gate tests (Vitest)
npm run build
```

For the simulation throughput benchmark and the browser end-to-end tests:

```bash
npm run test:perf  # 2000+ creatures under the 60 FPS budget
npm run test:e2e   # Playwright (needs: npx playwright install chromium)
```

## The one hard rule: determinism

The whole simulation must be **bit-reproducible from a seed**. In `src/sim/**` (core,
world, creatures, ecosystem, evolution):

- **No `Math.random`** — the only randomness is the seeded PRNG in `core/rng` (enforced by
  an ESLint rule).
- **No wall-clock / `Date.now` / `performance.now`** — time is the integer tick from
  `core/sim-clock`; real time only enters at the worker boundary.
- **Prefer pure arithmetic** (`+ - * / sqrt`) over transcendental functions; activations,
  headings and senses are built that way for cross-engine bit-identity.
- New `WorldState` fields are **appended** to the canonical serialization order and bump
  `SNAPSHOT_VERSION`.

`GATE 1` (two 10 000-tick runs hash-identical; save → load → continue unchanged) must stay
green for any sim change.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `feat(scope): …`,
`fix(scope): …`, `test(scope): …`, `docs: …`, `chore: …`. Small, logical commits.
