/**
 * `serializeCjs` (Plan 07-03 Task 1, RESEARCH § Pattern 6, D7-14).
 *
 * Pure recursive serializer that turns an arbitrary JS value tree into
 * CommonJS-compatible source. Used by `designspec init` to scaffold
 * `style-dictionary.config.cjs` from Phase 6's `defaultSdConfig`
 * (`Array<Config>` per D6-16 + RESEARCH Pitfall 1) — `JSON.stringify`
 * cannot emit the `module.exports = ` wrapper, double-quotes every key
 * (breaking SD users that assume bare-identifier keys are stable).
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
 *
 * Function values — Phase 7 WR-06 fix: `fn.toString()` returns the source
 * text of a function declaration. If the function captures any
 * module-scope binding (`filter: (t) => allowedTags.has(t.tag)` where
 * `allowedTags` is module-scope), the round-tripped `.cjs` file has NO
 * such binding in scope and the function fails at SD invocation time.
 * Pre-fix `serializeCjs` round-tripped functions blindly via `toString()`
 * — invisible-to-the-author latent bug.
 *
 * Post-fix policy: `serializeCjs` THROWS on encountering a function value
 * by default. `defaultSdConfig` (the only callsite today) contains no
 * functions, so the throw is unreachable in v1. When/if the project
 * extends `defaultSdConfig` with a callback, the author must either:
 *   1. Inline the closure into the literal (no module-scope captures), AND
 *   2. Pass `{ allowFunctions: true }` to opt in to round-tripping.
 *
 * The opt-in flag preserves the latent capability without making the
 * unsafe path the default.
 *
 * Threat note (T-7-05): `serializeCjs` only runs against `defaultSdConfig`
 * imported from `@designspec/style-dictionary` — workspace-trusted source.
 * Even with `allowFunctions: true`, no user-input ever flows in.
 */

const BARE_IDENTIFIER_RE = /^[a-z_$][\w$]*$/i

export interface SerializeCjsOptions {
  /**
   * When true, function values round-trip via `fn.toString()`. When false
   * (default), `serializeCjs` THROWS on encountering a function value —
   * the author must explicitly opt in after confirming the function
   * has no closure captures (Phase 7 WR-06 fix).
   */
  allowFunctions?: boolean
}

export function serializeCjs(
  value: unknown,
  indent: number = 0,
  options: SerializeCjsOptions = {},
): string {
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
    // WR-06 fix: fail-loud unless the caller opted in. fn.toString() is
    // unsafe for closures (captured identifiers won't exist in the
    // re-evaluated `.cjs` scope) — the silent breakage was reachable as
    // soon as anyone added a closure-bearing callback to defaultSdConfig.
    if (!options.allowFunctions) {
      const fnSource = (value as () => unknown).toString().slice(0, 80)
      throw new Error(
        `serializeCjs: refusing to serialize function value (round-trip via fn.toString() is unsafe for closures). `
        + `Pass { allowFunctions: true } to opt in after confirming no module-scope captures. `
        + `Function source preview: ${fnSource}${fnSource.length === 80 ? '…' : ''}`,
      )
    }
    return (value as () => unknown).toString()
  }

  // Array path FIRST — Array.isArray check before generic object path
  // (Pitfall 6: typeof [] === 'object' would otherwise route arrays through
  // the Object branch and emit stringified-numeric keys).
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '[]'
    }
    const items = value.map(v => `${padInner}${serializeCjs(v, indent + 1, options)}`)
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
      return `${padInner}${keyStr}: ${serializeCjs(obj[k], indent + 1, options)}`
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
 *
 * `defaultSdConfig` is closure-free in v1 (verified at
 * `packages/style-dictionary/src/defaultSdConfig.ts`); `serializeCjs`
 * therefore THROWS if anyone adds a function value without explicitly
 * opting in via `{ allowFunctions: true }`. This is the WR-06 fix's
 * explicit safety net.
 */
export function emitSdConfigCjs(defaultSdConfig: unknown): string {
  return `module.exports = ${serializeCjs(defaultSdConfig)}\n`
}
