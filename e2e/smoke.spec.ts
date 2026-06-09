import { expect, test } from '@playwright/test'

function digits(s: string): number {
  return Number(s.replace(/[^0-9]/g, ''))
}

test('boots the sim worker and renders a live, advancing population', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('sim-canvas')).toBeVisible()

  await expect
    .poll(async () => digits(await page.getByTestId('stat-pop').innerText()), { timeout: 20000 })
    .toBeGreaterThan(0)

  const t1 = digits(await page.getByTestId('stat-tick').innerText())
  await page.waitForTimeout(900)
  const t2 = digits(await page.getByTestId('stat-tick').innerText())
  expect(t2).toBeGreaterThan(t1)
})

test('pause halts the tick counter; play resumes it', async ({ page }) => {
  await page.goto('/')
  await expect
    .poll(async () => digits(await page.getByTestId('stat-pop').innerText()), { timeout: 20000 })
    .toBeGreaterThan(0)

  await page.getByTestId('play-toggle').click() // pause
  await page.waitForTimeout(400)
  const a = await page.getByTestId('stat-tick').innerText()
  await page.waitForTimeout(700)
  const b = await page.getByTestId('stat-tick').innerText()
  expect(b).toBe(a)

  await page.getByTestId('play-toggle').click() // resume
  await page.waitForTimeout(700)
  expect(digits(await page.getByTestId('stat-tick').innerText())).toBeGreaterThan(digits(b))
})
