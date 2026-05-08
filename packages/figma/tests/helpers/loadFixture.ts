/**
 * Load a JSON fixture from `tests/fixtures/<relativePath>`.
 *
 * Per D4-25: Phase 4 fixtures are JSON (raw Figma API responses), NOT TS.
 * This deviates from Phase 2 D2-26 (which standardized on TS fixtures);
 * the deviation is justified in 04-CONTEXT.md "Established Patterns" because
 * fixtures here represent external-system payloads — typecheck-time validation
 * against `client/types.ts` would defeat the point of testing the type guards.
 *
 * No HTTP-mocking library is used (D4-25): unit tests inject fakes; client-level
 * tests can use `baseUrl: file://`. This helper is the single fixture-load entry
 * point.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const FIXTURE_ROOT = join(__dirname, '..', 'fixtures')

export function loadFixture<T = unknown>(relativePath: string): T {
  const raw = readFileSync(join(FIXTURE_ROOT, relativePath), 'utf-8')
  return JSON.parse(raw) as T
}
