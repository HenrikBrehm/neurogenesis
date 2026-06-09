<p align="center">
  <img src="./assets/banner.svg" alt="NEUROGENESIS" width="100%" />
</p>

<h1 align="center">NEUROGENESIS</h1>

<p align="center">
  A browser-native, <strong>fully deterministic</strong> open-source ecosystem where neural
  creatures evolve over generations — and you can watch, steer, share, and dissect it.
</p>

<p align="center">
  <a href="https://github.com/YOUR_GITHUB_HANDLE/neurogenesis/actions/workflows/ci.yml"><img src="https://github.com/YOUR_GITHUB_HANDLE/neurogenesis/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/license-MIT-22d3ee" alt="MIT" />
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6" alt="TypeScript strict" />
  <img src="https://img.shields.io/badge/Next.js-15-000" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/determinism-bit--exact-e879f9" alt="bit-exact" />
</p>

<p align="center">
  <a href="https://github.com/YOUR_GITHUB_HANDLE/neurogenesis"><strong>Live demo</strong></a> ·
  <a href="#quickstart">Quickstart</a> ·
  <a href="#what-makes-this-different">What's different</a> ·
  <a href="#how-it-works">How it works</a>
  <br />
  <a href="https://vercel.com/new/clone?repository-url=https://github.com/YOUR_GITHUB_HANDLE/neurogenesis"><img src="https://vercel.com/button" alt="Deploy with Vercel" /></a>
</p>

> 📸 _Screenshots / a short capture of the live sim go here — drop them into `assets/`._

---

## What makes this different

Artificial-life sims are wonderful but tend to share three weaknesses: runs aren't
reproducible, evolution **stagnates** on one strategy, and the evolved "brains" are black
boxes. Many also need a desktop GPU. NEUROGENESIS is built around fixing exactly those.

|                      | The Bibites · carykh · ALIEN · Framsticks | **NEUROGENESIS**                                                     |
| -------------------- | ----------------------------------------- | -------------------------------------------------------------------- |
| **Reproducibility**  | runs drift; hard to share an exact world  | **bit-exact** from a seed; a world is a URL you can fork             |
| **Anti-stagnation**  | fitness-only → converges to one strategy  | live-switch **Natural / Novelty / MAP-Elites**; diversity charted    |
| **Interpretability** | network graph at best                     | live **activation heatmap + sensor→action wiring + neuron ablation** |
| **Reach**            | desktop / CUDA / native                   | **any browser**, no install, sim in a WebWorker                      |
| **Performance**      | FPS decays over long runs                 | **2000+ creatures at a steady 60 FPS**, measured, no decay           |

These are the three non-negotiable pillars: **determinism & seed-sharing**,
**anti-stagnation**, and **brain interpretability**.

## Quickstart

```bash
git clone https://github.com/YOUR_GITHUB_HANDLE/neurogenesis.git
cd neurogenesis
npm ci
npm run dev
```

Open <http://localhost:3000>. Press **Play**, click any creature to open its brain, and try
switching the evolution mode. Hit **Share** to copy a URL that reproduces your exact world.

## Features

- 🧬 **Evolving neural creatures** — each has a hand-written feed-forward + recurrent net
  built from its genome; movement, foraging, fleeing and hunting are all learned.
- ♻️ **A living ecosystem** — plants, energy budgets, reproduction, predator/prey, and
  scavengeable corpses that recycle energy.
- 🎛️ **Three evolution modes, live-switchable** — Natural Selection, Novelty Search, and
  MAP-Elites, with population / fitness / **diversity** / niche-coverage charts.
- 🔬 **Brain inspector** — click a creature for a live activation heatmap, the weighted
  connection graph, and **per-neuron ablation** ("mute a neuron, see what changes").
- 🔗 **Forkable worlds** — the seed + config encode into the URL; open it anywhere to get
  the bit-identical world.
- ⏱️ **Time controls** — pause, and 0.5× / 1× / 2× / 4× speed (speed scales ticks, never
  dt, so every speed is identical to a headless run of the same tick count).

## How it works

The whole simulation runs in a **WebWorker** on a fixed 60 Hz timestep and is the single
source of truth; the main thread only renders snapshots and sends commands, which is what
keeps rendering at 60 FPS regardless of sim load.

- **Determinism** — a seedable [`sfc32`](src/sim/core/rng.ts) PRNG (pure 32-bit lanes, so
  it's bit-identical across engines) is the _only_ source of randomness. Headings are unit
  vectors, vision is dot-products, and neuron activations are rational approximations — no
  `Math.random`, no wall-clock, no engine-dependent transcendental math in sim code. The
  entire world serializes to a compact byte layout with a 64-bit world hash.
- **Genome → brain** — a genome is body genes (diet, size, speed, vision, colour…) plus the
  weights of a fixed-topology recurrent net. Reproduction is mutate-on-copy; diet decides
  herbivore vs carnivore.
- **Evolution modes** — Natural lets the energy economy decide who reproduces; Novelty
  biases reproduction toward rare behaviours; MAP-Elites keeps an elite per behaviour niche
  and re-injects the whole discovered range — both measurably out-diversify pure fitness.

### Architecture

```mermaid
flowchart LR
  subgraph W["WebWorker · authoritative sim (60 Hz fixed step)"]
    RNG["core/rng · sfc32"] --> World["world · step engine"]
    Clock["core/sim-clock"] --> World
    World --> Genome["creatures/genome"]
    World --> Brain["creatures/brain"]
    World --> Senses["creatures/senses"]
    World --> Eco["ecosystem · energy / predation / corpses"]
    World --> Evo["evolution · Natural / Novelty / MAP-Elites"]
    World --> Ser["core/serialization · world hash"]
  end
  World -- "transferable frames" --> Render["render · Canvas2D"]
  World -- "telemetry + brain" --> UI["ui · HUD / charts / inspector"]
  Ser -- "seed + config" --> Share["share · URL fork"]
  Render --> Screen[("canvas")]
  UI --> Screen
```

## Verification (the gates)

Every claim is backed by a test (`npm run test`, plus `npm run test:perf` /
`npm run test:e2e`):

- **GATE 1 — Determinism:** two 10 000-tick runs of the same seed produce a bit-identical
  world hash; save → load → continue is unchanged.
- **GATE 2 — Stability:** dozens of headless generations with no NaN, no leak, no crash;
  mean fitness rises visibly over generations.
- **GATE 3 — Anti-stagnation:** in a controlled benchmark, Novelty and MAP-Elites reach
  ~7× the behavioural diversity and full niche coverage of pure fitness selection; a shared
  URL reproduces the same world.
- **GATE 4 — Performance:** 2000+ creatures at ~7.75 ms/tick (well under the 16.7 ms budget)
  with no frame-time decay, and a steady 60 FPS in the browser.

## Tech stack

Next.js 15 (App Router) · TypeScript (strict, no `any`) · WebWorker sim · Canvas2D render ·
[Zustand](https://github.com/pmndrs/zustand) UI state · Vitest (unit/gates) · Playwright
(e2e). The PRNG, neural net, evolution and MAP-Elites are all hand-written.

## Scripts

| Script              | Purpose                                          |
| ------------------- | ------------------------------------------------ |
| `npm run dev`       | Start the dev server                             |
| `npm run build`     | Production build                                 |
| `npm run start`     | Serve the production build                       |
| `npm run typecheck` | `tsc --noEmit`                                   |
| `npm run lint`      | ESLint                                           |
| `npm run format`    | Prettier write                                   |
| `npm run test`      | Vitest unit + gate tests                         |
| `npm run test:perf` | 2000-creature throughput benchmark (GATE 4)      |
| `npm run test:e2e`  | Playwright end-to-end (needs a Chromium install) |

## Roadmap

- Sexual reproduction (crossover) and richer body morphologies
- WebGL instanced renderer for 10k+ creatures
- Snapshot import/export (fork from a mid-run state, not just the seed)
- Sustainable predator-prey tuning across all seeds; omnivore diets
- Shareable, replayable "highlight" recordings

## Contributing

PRs welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md). The one hard rule: **don't break
determinism** in `src/sim/**`.

## License

[MIT](./LICENSE) © 2026 Henrik
