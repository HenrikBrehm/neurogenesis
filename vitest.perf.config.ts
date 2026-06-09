import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Performance benchmarks. Excluded from the default `npm test` (timing-sensitive,
// kept out of CI gating) and run explicitly via `npm run test:perf`.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.perf.test.ts'],
    passWithNoTests: true,
    testTimeout: 120_000,
  },
})
