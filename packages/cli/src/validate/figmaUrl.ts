/**
 * `buildFigmaUrl(fileId, nodeId)` — pure helper producing a Figma deep-link
 * targeting a specific node (Phase 7 D7-18).
 *
 * Format per `docs/technical-spec.md:406`:
 *
 *     https://www.figma.com/file/<encoded-fileId>/?node-id=<encoded-nodeId>
 *
 * `fileId` and `nodeId` are user-supplied (sourced from `Config` + `Ir`); both
 * pass through `encodeURIComponent` per the precedent at
 * `packages/figma/src/client/index.ts:65,69,73`. `nodeId` typically contains a
 * colon (`1:1`) which must be percent-encoded to survive copy/paste through
 * URL-aware shells and chat clients (`%3A`).
 *
 * CLI-local — NOT in `@designspec/figma` — so URL conventions can evolve
 * without a semver bump on the source-adapter package surface (D7-18
 * rationale).
 *
 * quick-260513-l2q: this file now hosts BOTH a builder (`buildFigmaUrl`) and
 * an extractor (`parseFigmaUrl`). Colocation is the explicit choice from
 * CONTEXT.md §Claude's Discretion — URL-shape logic stays in one place so a
 * future change to Figma's canonical URL forms touches one module, not two.
 * The extractor is consumed by `designspec init`'s file-id prompt
 * (`commands/init.ts`) to accept either a bare id or a Figma URL.
 */

import { ConfigValidationError } from '../errors/index.js'

export function buildFigmaUrl(fileId: string, nodeId: string): string {
  return `https://www.figma.com/file/${encodeURIComponent(fileId)}/?node-id=${encodeURIComponent(nodeId)}`
}

/**
 * `parseFigmaUrl(input)` — pure helper that resolves a user-supplied string
 * (bare id OR Figma URL) to a canonical Figma file id (quick-260513-l2q,
 * CONTEXT.md §Input format, §Validation).
 *
 * Resolution contract:
 *   1. `input` is trimmed; empty → `ConfigValidationError('--file-id', ...)`.
 *   2. Inputs that look like URLs (`'://' present` OR `'figma.com'`/`'www.figma.com'`
 *      prefix OR `'http'` prefix) are parsed via `new URL(...)`. Schemeless
 *      `www.figma.com/...` strings have `https://` prepended first so
 *      `URL` accepts them.
 *   3. Walk the parsed pathname's segments; the id is the segment IMMEDIATELY
 *      after a `'file'` or `'design'` segment (case-sensitive — Figma uses
 *      lowercase canonically). Other forms (`/proto/`, `/community/`)
 *      surface as `ConfigValidationError('--file-id', ...)`.
 *   4. Otherwise (no URL shape) → the trimmed input IS the id; return verbatim.
 *      Per CONTEXT.md §Validation we do NOT enforce a regex shape on the bare
 *      id — wrong ids will surface as a Figma API 404 at pull time, matching
 *      the existing posture for `FIGMA_TOKEN` (quick win, no over-validation).
 *
 * Threat note (T-l2q-01..T-l2q-04, see plan §threat_model): the returned id
 * is single-quoted into the scaffolded `designspec.config.ts` by
 * `buildDesignspecConfigTemplate`. Canonical Figma ids are alphanumeric
 * (no `'` / `\` / newline hazard); the resulting file is TypeScript (not a
 * shell command). Worst-case adversarial input produces a TS syntax error
 * the user sees on next `pnpm build` — accepted disposition. `URL`'s own
 * O(path-segments) bound and try/catch wrapping keep DoS surface flat.
 */
export function parseFigmaUrl(input: string): string {
  const trimmed = input.trim()
  if (trimmed.length === 0) {
    throw new ConfigValidationError(
      '--file-id',
      new Error('Figma file id is required (got empty input).'),
    )
  }

  // Heuristic: does this look like a URL? We accept the same forms a user
  // might paste from the Figma address bar — including scheme-less
  // `www.figma.com/...` and the rare `figma.com/...` (without `www`).
  const looksLikeUrl
    = trimmed.includes('://')
      || trimmed.startsWith('figma.com')
      || trimmed.startsWith('www.figma.com')
      || trimmed.startsWith('http')

  if (!looksLikeUrl) {
    // Bare id — per CONTEXT.md §Validation we do NOT shape-check it.
    return trimmed
  }

  // Prepend https:// if needed so `new URL(...)` accepts the input. The
  // scheme is irrelevant for extraction — we only walk the pathname.
  const withScheme = trimmed.includes('://') ? trimmed : `https://${trimmed}`

  let parsed: URL
  try {
    parsed = new URL(withScheme)
  }
  catch (err) {
    throw new ConfigValidationError(
      '--file-id',
      new Error(
        `Could not extract a Figma file id from URL: ${trimmed}`
        + ` (URL parse failed: ${err instanceof Error ? err.message : String(err)})`,
      ),
    )
  }

  // `pathname` always starts with '/' so `split('/')` yields a leading empty
  // string we filter out below. The bounds check `i < segments.length - 1`
  // guarantees `segments[i + 1]` is in range, but `noUncheckedIndexedAccess`
  // still types it as `string | undefined` — handle the narrowing explicitly.
  const segments = parsed.pathname.split('/').filter(s => s.length > 0)
  for (let i = 0; i < segments.length - 1; i++) {
    if (segments[i] === 'file' || segments[i] === 'design') {
      const idSegment = segments[i + 1]
      if (idSegment !== undefined && idSegment.length > 0)
        return idSegment
    }
  }

  throw new ConfigValidationError(
    '--file-id',
    new Error(`Could not extract a Figma file id from URL: ${trimmed}`),
  )
}
