/**
 * Deliberately malformed `designspec.config.ts` fixture — missing the required
 * `source` field. Used to exercise the
 * `validateConfig → ConfigValidationError` path in `loadConfig` tests
 * (Plan 07-02, RESEARCH Pitfall 1).
 *
 * The `as never` cast is intentional: it lets the fixture compile under
 * `verbatimModuleSyntax: true` while still failing `validateConfig`'s structural
 * check at runtime (Zod throws plain `Error('Invalid Config: …')`, not
 * `ZodError` — Pitfall 1).
 */
export default {
  emitters: [],
  pipeline: [],
} as never
