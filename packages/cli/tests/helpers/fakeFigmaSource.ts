/**
 * `createFakeFigmaSource(fixtureName)` — test-only `SourceAdapter` that
 * returns a hand-built IR fixture instead of hitting the Figma API
 * (Plan 07-04 D7-29).
 *
 * Used by:
 *   - Plan 04 (this plan) `runPull` integration tests
 *   - Plan 07 e2e tests (full source → pipeline → emitters round-trip)
 *
 * `name: 'figma'` MUST match the real source name (`packages/figma/src/source.ts:44`)
 * because:
 *   - `validate`'s `figmaUrl` builder (Plan 05) inspects `config.source.name`
 *   - `pull tokens`/`pull components` filtering (Plan 04 `filterEmitters`)
 *     keys off Emitter names but the SOURCE name shows up in manifest as
 *     `source.kind: 'figma'`. Drift here would silently break downstream
 *     consumers.
 */
import type { Ir, SourceAdapter, SourceContext } from '@designspec/core'
import { happyPath3Components } from '../fixtures/figma-responses/happy-path-3-components.js'
import { with1ComponentModified } from '../fixtures/figma-responses/with-1-component-modified.js'
import { with1ComponentRemoved } from '../fixtures/figma-responses/with-1-component-removed.js'

const FIXTURES: Record<string, Ir> = {
  'happy-path-3-components': happyPath3Components,
  'with-1-component-modified': with1ComponentModified,
  'with-1-component-removed': with1ComponentRemoved,
}

export interface FakeFigmaSourceOptions {
  /**
   * Optional override that makes the adapter throw — used to test the
   * partial-failure / exit-code path (e.g. injecting a `FigmaApiError(401)`
   * without standing up a fake HTTP server).
   */
  throwOnPull?: Error
  /**
   * Optional callback invoked with the SourceContext at the start of `pull`.
   * Used by tests that need to exercise source-adapter `ctx.log.{info,warn,error}`
   * calls (checker W7 — verifies LoggerWithCapture aggregates source-side
   * Issues into the manifest with `source: 'source'`).
   */
  onPull?: (ctx: SourceContext) => void
}

export function createFakeFigmaSource(
  fixtureName: string,
  options: FakeFigmaSourceOptions = {},
): SourceAdapter {
  return {
    name: 'figma',
    async pull(ctx: SourceContext): Promise<Ir> {
      if (options.throwOnPull)
        throw options.throwOnPull
      // Allow the test to inject log calls before returning the IR — exercises
      // the LoggerWithCapture capture path.
      options.onPull?.(ctx)
      const ir = FIXTURES[fixtureName]
      if (!ir)
        throw new Error(`Unknown fakeFigmaSource fixture: ${fixtureName}`)
      // Structural clone so tests cannot mutate the shared fixture across runs.
      return JSON.parse(JSON.stringify(ir)) as Ir
    },
  }
}
