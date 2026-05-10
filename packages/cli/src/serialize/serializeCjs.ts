/**
 * `serializeCjs` (Plan 07-03 Task 1, RESEARCH § Pattern 6, D7-14).
 *
 * Pure recursive serializer that turns an arbitrary JS value tree into
 * CommonJS-compatible source. Used by `designspec init` to scaffold
 * `style-dictionary.config.cjs` from Phase 6's `defaultSdConfig`
 * (`Array<Config>` per D6-16 + RESEARCH Pitfall 1) — `JSON.stringify`
 * cannot emit the `module.exports = ` wrapper, double-quotes every key
 * (breaking SD users that assume bare-identifier keys are stable), and
 * cannot serialize FUNCTION values that user-edited platforms may carry
 * (e.g. a `filter: (token) => …` callback).
 *
 * Pitfall 6 (RESEARCH § Array<Config>): Array.isArray MUST be the FIRST
 * branch — `typeof [] === 'object'` would otherwise route arrays through
 * the Object path and emit `{ '0': {...}, '1': {...} }` (broken — SD
 * expects an array of configs, not a stringified-numeric-key object).
 *
 * Output conventions:
 *   - 2-space indent.
 *   - Strings double-quoted via JSON.stringify (proper escape handling).
 *   - Object keys: bare-identifier-safe → unquoted; everything else →
 *     JSON.stringify-quoted (handles hyphens like `'css-light'`).
 *   - Trailing comma after the last entry (CJS allows them; matches
 *     prettier's default for multi-line literals).
 *   - Functions emitted as `fn.toString()`. Arrow functions and method
 *     shorthand both round-trip cleanly through `new Function('return (' + … + ')')`.
 *
 * Threat note (T-7-05): `serializeCjs` only runs against `defaultSdConfig`
 * imported from `@designspec/style-dictionary` — workspace-trusted source.
 * The function-value path is necessary for Phase 6 D6-16's eventual filter
 * callback addition; round-trip via `fn.toString()` is safe because the
 * source is workspace-internal, not user-input.
 */

const BARE_IDENTIFIER_RE = /^[a-z_$][\w$]*$/i

export function serializeCjs(value: unknown, indent: number = 0): string {
  const pad = '  '.repeat(indent)
  const padInner = '  '.repeat(indent + 1)

  if (value === null || value === undefined) {
    return 'null'
  }

  const t = typeof value

  if (t === 'number' || t === 'boolean') {
    return String(value)
  }

  if (t === 'string') {
    return JSON.stringify(value)
  }

  if (t === 'function') {
    return (value as () => unknown).toString()
  }

  // Array path FIRST — Array.isArray check before generic object path
  // (Pitfall 6: typeof [] === 'object' would otherwise route arrays through
  // the Object branch and emit stringified-numeric keys).
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '[]'
    }
    const items = value.map(v => `${padInner}${serializeCjs(v, indent + 1)}`)
    return `[\n${items.join(',\n')},\n${pad}]`
  }

  if (t === 'object') {
    const obj = value as Record<string, unknown>
    const keys = Object.keys(obj)
    if (keys.length === 0) {
      return '{}'
    }
    const entries = keys.map((k) => {
      const keyStr = BARE_IDENTIFIER_RE.test(k) ? k : JSON.stringify(k)
      return `${padInner}${keyStr}: ${serializeCjs(obj[k], indent + 1)}`
    })
    return `{\n${entries.join(',\n')},\n${pad}}`
  }

  // Symbol, BigInt, and any other exotic types fall through here.
  // Round-trip-safe substitute is null (CJS has no Symbol literal).
  return 'null'
}

/**
 * Wraps `serializeCjs` to produce a complete `.cjs` source string with the
 * `module.exports = ` prefix and trailing newline.
 *
 * The output is consumed by `createRequire(...)(<absPath>)` in Phase 6's
 * `resolveConfig.ts` — the round-trip test in `serializeCjs.test.ts`
 * verifies deep equality against the original `defaultSdConfig`.
 */
export function emitSdConfigCjs(defaultSdConfig: unknown): string {
  return `module.exports = ${serializeCjs(defaultSdConfig)}\n`
}
