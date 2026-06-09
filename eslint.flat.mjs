import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FlatCompat } from '@eslint/eslintrc'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const compat = new FlatCompat({ baseDirectory: __dirname })

/**
 * ESLint flat config.
 *
 * Named `eslint.flat.mjs` (not the conventional `eslint.config.mjs`) and invoked via
 * `eslint --no-config-lookup --config eslint.flat.mjs .` (see the "lint" script in
 * package.json). Functionally identical to a standard flat config.
 */
const config = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      '.scratch/**',
      'next-env.d.ts',
      '*.config.{js,mjs,cjs,ts}',
      'eslint.flat.mjs',
      'next.config.mjs',
      'vitest.config.ts',
      'vitest.perf.config.ts',
      'playwright.config.ts',
    ],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  ...compat.extends('prettier'),
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message:
            'Math.random is non-deterministic and banned in sim code. Use the seeded PRNG from @/sim/core/rng.',
        },
      ],
    },
  },
  {
    files: ['**/*.test.ts', '**/*.perf.test.ts', 'e2e/**'],
    rules: {
      'no-restricted-properties': 'off',
    },
  },
]

export default config
