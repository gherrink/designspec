import process from 'node:process'
import { validateIr } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { figmaSource } from '../../src/source.js'
import { silentLogger } from '../helpers/silentLogger.js'

const FIGMA_TOKEN = process.env.FIGMA_TOKEN
const FIGMA_TEST_FILE_ID = process.env.FIGMA_TEST_FILE_ID
const skipReason = !FIGMA_TOKEN || !FIGMA_TEST_FILE_ID

/**
 * Live integration test (D4-24).
 *
 * Gated on BOTH `FIGMA_TOKEN` AND `FIGMA_TEST_FILE_ID` env vars; absent →
 * passing skip via `it.skipIf` (NOT `describe.skipIf`, so the import graph
 * still loads — preserves drift-test coverage).
 *
 * Per D1-10 + D4-24: this file lives under `tests/live/` which is excluded
 * from the figma project's `vitest.config.ts` (excludes `tests/live/**`) and
 * included only by `vitest.live.config.ts`. CI runs `pnpm test` which uses
 * the root projects list — `vitest.live.config.ts` is NOT in it, so live
 * tests never run in CI per CON-testing-strategy.
 *
 * Run locally with `pnpm test:live` after setting both env vars.
 */
describe('figmaSource — live smoke (D4-24)', () => {
  it.skipIf(skipReason)('pulls a real file and validates as Ir', async () => {
    const adapter = figmaSource({
      fileId: FIGMA_TEST_FILE_ID!,
      source: { file: 'rest', variables: 'rest' },
    })
    const { logger } = silentLogger()
    const ir = await adapter.pull({ log: logger })
    expect(() => validateIr(ir)).not.toThrow()
    expect(ir.components.length).toBeGreaterThan(0)
    expect(ir.tokens.length).toBeGreaterThan(0)
  }, 30_000) // 30s timeout — accommodates large test files
})
