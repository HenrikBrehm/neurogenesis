import { expect, test } from '@playwright/test'

// GATE 3 (sharing): a shared URL reproduces the identical world. The bit-exact world-hash
// equivalence is proven headlessly in the unit tests; here we confirm the in-browser fork
// path — opening the shared link in a fresh page restores the same seed/world.
test('a shared URL reproduces the same world in a fresh page', async ({ page, context }) => {
  await page.goto('/')
  await expect.poll(async () => page.getByTestId('seed').innerText()).not.toBe('…')

  await page.getByRole('button', { name: /Share/ }).click()
  const url = page.url()
  expect(url).toContain('#w=')
  const seed1 = await page.getByTestId('seed').innerText()

  const page2 = await context.newPage()
  await page2.goto(url)
  await expect
    .poll(async () => page2.getByTestId('seed').innerText(), { timeout: 20000 })
    .toBe(seed1)
})
