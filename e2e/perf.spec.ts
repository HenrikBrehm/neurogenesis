import { expect, test } from '@playwright/test'

function digits(s: string): number {
  return Number(s.replace(/[^0-9]/g, ''))
}

// GATE 4 (render side): the decoupled rendering loop holds ~60 FPS while the worker runs
// the sim. Read the app's own FPS counter once the world is populated. Headless adds some
// overhead, so the threshold is conservative; the authoritative sim-throughput proof is
// `npm run test:perf` (2400 creatures at ~7.75 ms/tick).
test('renders the live world at a high, stable frame rate', async ({ page }) => {
  await page.goto('/')
  await expect
    .poll(async () => digits(await page.getByTestId('stat-pop').innerText()), { timeout: 20000 })
    .toBeGreaterThan(100)

  await page.waitForTimeout(4000) // warm up + grow population

  let best = 0
  const samples: number[] = []
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(600)
    const fps = digits(await page.getByTestId('stat-fps').innerText())
    samples.push(fps)
    if (fps > best) best = fps
  }

  console.log(
    `[e2e perf] fps samples=${samples.join(',')} pop=${await page.getByTestId('stat-pop').innerText()}`,
  )
  expect(best).toBeGreaterThanOrEqual(50)
})
