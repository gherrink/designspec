/**
 * Round-trip body parser (Phase 08.5 Plan 01 — D8.5-17 / D8.5-18 / ROADMAP #6).
 *
 * Test-only line-oriented parser that reconstructs `{variants, props, tokensUsed}`
 * from the MDX body of a rendered Component file. Verifies "no info loss" as
 * the output shape trims through Waves 2-5. NOT exported from `src/index.ts`
 * (D8.5-02). Belt-and-braces negative assertion in `tests/public-surface.test.ts`.
 *
 * Format flag (D8.5-17 / Pitfall 6):
 *  - `legacy` (default — current post-08.4 output): 4-col Props table with
 *    `allowed` column and `#<nodeId>`-bearing names; `## Tokens` may carry
 *    `**Color**`/`**Other**` group headers (atomic) or variant-set headings.
 *  - `lean` (post-Wave 4): 3-col Props table with bare names and interleaved
 *    `- allowed: ...` sub-bullets; `## Tokens` flat for atomic; suppression
 *    notes (`*Tokens do not vary by \`A\`.*`) broadcast across suppressed axes.
 *
 * Bullet template (mirrors `compose.ts:formatTokenBullet`):
 *   `- \`prop\` → \`tokenName\``  OR  `- \`prop\` (\`nodeName\`) → \`tokenName\``
 *
 * Empty-section semantics: missing `## Variants` → `variants: null`;
 * missing `## Props` → `props: []`; missing `## Tokens` → `tokensUsed: []`.
 *
 * Error policy: `ParseBodyError` on frontmatter delimiter missing, malformed
 * props/variants tables, or token bullets outside both shapes.
 *
 * Purity (D-53): zero FS / `Date.now` / `process.env` / `console.*`.
 */
import type { Prop, TokenReference, VariantMatrix } from '@designspec/core'

export interface ParseBodyResult {
  variants: VariantMatrix | null
  props: Prop[]
  tokensUsed: TokenReference[]
}

export class ParseBodyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ParseBodyError'
  }
}

export interface ParseBodyOptions {
  format?: 'legacy' | 'lean'
}

const EM_DASH = '—' // U+2014

/** Bullet template — matches `compose.ts:formatTokenBullet` (lines 75-79). */
const TOKEN_BULLET_RE = /^- `([^`]+)`(?: \(`([^`]+)`\))? → `([^`]+)`$/

/** Split a Markdown pipe-table row into trimmed cells (handles `\|` escapes). */
function splitRow(line: string): string[] {
  const SENTINEL = 'PIPE'
  const safe = line.replace(/\\\|/g, SENTINEL)
  const parts = safe.split('|').map(c => c.trim().replaceAll(SENTINEL, '|'))
  if (parts[0] === '')
    parts.shift()
  if (parts.length > 0 && parts[parts.length - 1] === '')
    parts.pop()
  return parts
}

/** True iff the line is a Markdown table separator row (e.g. `| --- | --- |`). */
function isSeparatorRow(line: string): boolean {
  return /^\|\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|$/.test(line.trim())
}

/** Split body on `^## ` headings, returning a map of heading → section body lines. */
function partitionSections(bodyLines: string[]): Map<string, string[]> {
  const sections = new Map<string, string[]>()
  let currentHeading: string | null = null
  let currentLines: string[] = []
  for (const line of bodyLines) {
    const h2 = /^## (.+)$/.exec(line)
    if (h2 !== null) {
      if (currentHeading !== null)
        sections.set(currentHeading, currentLines)
      currentHeading = h2[1]!.trim()
      currentLines = []
    }
    else if (currentHeading !== null) {
      currentLines.push(line)
    }
  }
  if (currentHeading !== null)
    sections.set(currentHeading, currentLines)
  return sections
}

/**
 * Parse `## Variants` into VariantMatrix axes. Header-row column indexing
 * per Pitfall 8 — never position-match the keyword `default` against value
 * strings (the `state` axis literally contains the value `default`).
 */
function parseVariantsSection(lines: string[] | undefined): VariantMatrix['axes'] | null {
  if (lines === undefined)
    return null
  const body = lines.filter(l => l.trim().length > 0)
  if (body.length === 0)
    return null
  let headerIdx = -1
  let separatorIdx = -1
  for (let i = 0; i < body.length; i++) {
    const l = body[i]!
    if (!l.startsWith('|'))
      continue
    if (isSeparatorRow(l)) {
      separatorIdx = i
      break
    }
    if (headerIdx === -1)
      headerIdx = i
  }
  if (headerIdx === -1 || separatorIdx !== headerIdx + 1)
    throw new ParseBodyError('variants table malformed')
  const headers = splitRow(body[headerIdx]!).map(h => h.toLowerCase())
  const axisIdx = headers.indexOf('axis')
  const valuesIdx = headers.indexOf('values')
  const defaultIdx = headers.indexOf('default')
  if (axisIdx === -1 || valuesIdx === -1 || defaultIdx === -1)
    throw new ParseBodyError('variants table malformed')
  const axes: VariantMatrix['axes'] = []
  for (let i = separatorIdx + 1; i < body.length; i++) {
    const row = body[i]!
    if (!row.startsWith('|'))
      break
    const cells = splitRow(row)
    if (cells.length < headers.length)
      continue
    const values = cells[valuesIdx]!.split(/,\s*/).map(v => v.trim()).filter(v => v.length > 0)
    const axis: VariantMatrix['axes'][number] = { name: cells[axisIdx]!, values }
    const defaultCell = cells[defaultIdx]!
    if (defaultCell !== EM_DASH && defaultCell.length > 0)
      axis.default = defaultCell
    axes.push(axis)
  }
  return axes
}

/**
 * Parse `## Props` into a `Prop[]`. Legacy = 4-column with `#<nodeId>` strip
 * and inline `allowed` column. Lean = 3-column with interleaved `- allowed:`
 * sub-bullets between broken sub-tables.
 */
function parsePropsSection(lines: string[] | undefined, format: 'legacy' | 'lean'): Prop[] {
  if (lines === undefined)
    return []
  const props: Prop[] = []
  let i = 0
  let pendingAllowedFor: number | null = null
  while (i < lines.length) {
    const line = lines[i]!
    if (line.trim().length === 0) {
      i++
      continue
    }
    if (format === 'lean') {
      const allowedMatch = /^- allowed: ?(\S.*)$/.exec(line.trim())
      if (allowedMatch !== null) {
        const list = allowedMatch[1]!.split(/,\s*/).map(s => s.trim()).filter(s => s.length > 0)
        if (pendingAllowedFor !== null) {
          const target = props[pendingAllowedFor]!
          if (target.kind === 'instanceSwap')
            target.allowedComponents = list
        }
        pendingAllowedFor = null
        i++
        continue
      }
    }
    if (line.startsWith('|')) {
      const headers = splitRow(line).map(h => h.toLowerCase())
      if (i + 1 >= lines.length || !isSeparatorRow(lines[i + 1]!))
        throw new ParseBodyError('props table malformed')
      const expectedCols = format === 'legacy' ? 4 : 3
      if (headers.length !== expectedCols)
        throw new ParseBodyError('props table malformed')
      const nameIdx = headers.indexOf('name')
      const kindIdx = headers.indexOf('kind')
      const defaultIdx = headers.indexOf('default')
      const allowedIdx = format === 'legacy' ? headers.indexOf('allowed') : -1
      if (nameIdx === -1 || kindIdx === -1 || defaultIdx === -1
        || (format === 'legacy' && allowedIdx === -1)) {
        throw new ParseBodyError('props table malformed')
      }
      i += 2
      while (i < lines.length) {
        const row = lines[i]!
        if (!row.startsWith('|'))
          break
        const cells = splitRow(row)
        if (cells.length < headers.length) {
          i++
          continue
        }
        // D8.5-07 / D8.5-13: strip `#<nodeId>` — idempotent on bare names.
        // Phase 08.5 REVIEW WR-01: regex tightened to trailing `#<digits>:<digits>`
        // only, mirroring the renderer side (`tables.ts:110`) and the Figma-side
        // `sanitizeSlotName` contract. Mid-string `#` tokens (`tag#hot`) survive.
        const name = cells[nameIdx]!.replace(/#\d+:\d+$/, '')
        const kindStr = cells[kindIdx]!
        const defaultCell = cells[defaultIdx]!
        if (kindStr === 'boolean') {
          props.push({ kind: 'boolean', name, default: defaultCell === 'true' })
        }
        else if (kindStr === 'text') {
          const textDefault = defaultCell === EM_DASH ? undefined : defaultCell
          props.push(textDefault === undefined
            ? { kind: 'text', name }
            : { kind: 'text', name, default: textDefault })
        }
        else if (kindStr === 'instanceSwap') {
          const instDefault = defaultCell === EM_DASH ? undefined : defaultCell
          let allowed: string[] = []
          if (format === 'legacy') {
            const allowedCell = cells[allowedIdx]!
            allowed = allowedCell === EM_DASH
              ? []
              : allowedCell.split(/,\s*/).map(s => s.trim()).filter(s => s.length > 0)
          }
          props.push(instDefault === undefined
            ? { kind: 'instanceSwap', name, allowedComponents: allowed }
            : { kind: 'instanceSwap', name, default: instDefault, allowedComponents: allowed })
          if (format === 'lean')
            pendingAllowedFor = props.length - 1
        }
        i++
      }
      if (format === 'legacy')
        pendingAllowedFor = null
      continue
    }
    i++
  }
  return props
}

/** Parse a single token bullet line; throws on shape outside both bullet templates. */
function parseTokenBullet(line: string): TokenReference {
  const m = TOKEN_BULLET_RE.exec(line)
  if (m === null)
    throw new ParseBodyError('unrecognized token bullet shape')
  const property = m[1]!
  const nodeName = m[2]
  const tokenName = m[3]!
  return nodeName === undefined
    ? { property, tokenName }
    : { property, tokenName, nodeName }
}

interface ParsedTokensResult {
  flat: TokenReference[]
  perCellEntries: Record<string, TokenReference[]>
  suppressedAxes: string[]
}

/**
 * Parse `## Tokens` — returns the flat top-level union AND per-cell entries
 * (variant-set). Atomic legacy tolerates `**Color**`/`**Other**` headers;
 * atomic lean is a flat bullet list. Variant-set: `### axis=value` heading
 * hierarchy + bullets. Lean format: `*Tokens do not vary by \`A\`.*` notes
 * broadcast collected entries across axis A's values.
 */
function parseTokensSection(
  lines: string[] | undefined,
  format: 'legacy' | 'lean',
): ParsedTokensResult {
  if (lines === undefined)
    return { flat: [], perCellEntries: {}, suppressedAxes: [] }
  const hasHeadings = lines.some(l => /^### .+=.+/.test(l))
  // Plan 08.5-04 sub-commit B / D8.5-15b edge case: when ALL axes are
  // no-info-suppressed, the renderer emits per-axis notes followed by a
  // flat top-level bullet list — NO `### axis=value` headings at all.
  // The parser must still capture suppressed-axis names so the caller can
  // broadcast the flat tokens across every axis's value (lean only).
  const hasSuppressionNotes = format === 'lean'
    && lines.some(l => /^\*Tokens do not vary by `[^`]+`\.\*$/.test(l.trim()))
  const isVariantSet = hasHeadings || hasSuppressionNotes
  const result: ParsedTokensResult = { flat: [], perCellEntries: {}, suppressedAxes: [] }
  if (!isVariantSet) {
    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed.length === 0)
        continue
      if (trimmed.startsWith('**') && trimmed.endsWith('**'))
        continue // group header (legacy)
      if (!trimmed.startsWith('- '))
        continue
      result.flat.push(parseTokenBullet(trimmed))
    }
    return result
  }
  // Variant-set path — walk the heading hierarchy.
  const headingStack: Array<[string, string]> = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed.length === 0)
      continue
    if (format === 'lean') {
      const supMatch = /^\*Tokens do not vary by `([^`]+)`\.\*$/.exec(trimmed)
      if (supMatch !== null) {
        result.suppressedAxes.push(supMatch[1]!)
        continue
      }
    }
    const headingMatch = /^(#{3,6}) ([^=]+)=(.+)$/.exec(trimmed)
    if (headingMatch !== null) {
      const depth = headingMatch[1]!.length - 3 // ### = 0, #### = 1, etc.
      const axisName = headingMatch[2]!.trim()
      const axisValue = headingMatch[3]!.trim()
      headingStack.length = depth
      headingStack.push([axisName, axisValue])
      continue
    }
    if (trimmed.startsWith('- ')) {
      const ref = parseTokenBullet(trimmed)
      const cellKey = headingStack.map(([n, v]) => `${n}=${v}`).join(',')
      const arr = result.perCellEntries[cellKey] ?? []
      arr.push(ref)
      result.perCellEntries[cellKey] = arr
      result.flat.push(ref)
    }
  }
  // Dedup flat by (property, tokenName, nodeName ?? '') triple key.
  const seen = new Set<string>()
  const deduped: TokenReference[] = []
  for (const r of result.flat) {
    const key = `${r.property} ${r.tokenName} ${r.nodeName ?? ''}`
    if (seen.has(key))
      continue
    seen.add(key)
    deduped.push(r)
  }
  result.flat = deduped
  return result
}

/** Strip YAML frontmatter; throw when delimiters missing. */
function stripFrontmatter(mdx: string): string {
  if (!mdx.startsWith('---\n'))
    throw new ParseBodyError('frontmatter delimiter missing')
  const closingIdx = mdx.indexOf('\n---\n', 4)
  if (closingIdx === -1)
    throw new ParseBodyError('frontmatter delimiter missing')
  return mdx.slice(closingIdx + '\n---\n'.length)
}

/**
 * Broadcast collected per-cell entries across all values of every suppressed
 * axis (lean format). Inverts the renderer's drop-axis-from-hierarchy step
 * by reconstructing the cellKey with the suppressed axis pieces interleaved
 * in canonical axes-index order (matches `compose.ts:161`).
 */
function broadcastSuppressedAxes(
  perCellEntries: Record<string, TokenReference[]>,
  suppressedAxes: string[],
  axes: VariantMatrix['axes'],
): Record<string, TokenReference[]> {
  let working: Record<string, TokenReference[]> = { ...perCellEntries }
  for (const suppressedName of suppressedAxes) {
    const axisDef = axes.find(a => a.name === suppressedName)
    if (axisDef === undefined)
      continue
    const expanded: Record<string, TokenReference[]> = {}
    for (const [cellKey, refs] of Object.entries(working)) {
      const pieces = cellKey.length > 0
        ? cellKey.split(',').map((seg) => {
            const eq = seg.indexOf('=')
            return [seg.slice(0, eq), seg.slice(eq + 1)] as [string, string]
          })
        : []
      for (const value of axisDef.values) {
        const next = [...pieces, [suppressedName, value] as [string, string]]
        const ordered = axes
          .map(a => next.find(p => p[0] === a.name))
          .filter((p): p is [string, string] => p !== undefined)
          .map(([n, v]) => `${n}=${v}`)
          .join(',')
        // Phase 08.5 REVIEW WR-02: shallow-copy `refs` per expansion so the
        // SAME TokenReference[] is not aliased to multiple cellKeys. Without
        // this copy, a caller that mutates `entries[cellKey].tokensUsed`
        // (push, splice, in-place sort) on one expanded cell would silently
        // corrupt every other broadcast sibling. TokenReference values
        // themselves are not deep-copied — the parser produces fresh objects
        // per source bullet, so per-cell uniqueness only requires distinct
        // outer arrays.
        expanded[ordered] = [...refs]
      }
    }
    working = expanded
  }
  return working
}

export function parseBody(mdx: string, opts?: ParseBodyOptions): ParseBodyResult {
  const format: 'legacy' | 'lean' = opts?.format ?? 'legacy'
  const body = stripFrontmatter(mdx)
  const sections = partitionSections(body.split('\n'))
  const axes = parseVariantsSection(sections.get('Variants'))
  const props = parsePropsSection(sections.get('Props'), format)
  const tokens = parseTokensSection(sections.get('Tokens'), format)

  let variants: VariantMatrix | null = null
  if (axes !== null && axes.length > 0) {
    const entries: VariantMatrix['entries'] = {}
    if (format === 'lean' && tokens.suppressedAxes.length > 0) {
      // Broadcast output is AUTHORITATIVE — perCellEntries keys are the
      // SURVIVING-axes-only cellKeys (e.g. `state=default`) and broadcasting
      // expands them into full-axis cellKeys (`mode=light,state=default`,
      // `mode=dark,state=default`). The pre-broadcast survivor keys must NOT
      // linger in `entries` or they shadow the expanded ones (Plan 08.5-04
      // Task 2 / D8.5-15b — caught by `all-axes-no-info` round-trip test).
      const broadcast = broadcastSuppressedAxes(tokens.perCellEntries, tokens.suppressedAxes, axes)
      for (const [cellKey, refs] of Object.entries(broadcast))
        entries[cellKey] = { tokensUsed: refs }
    }
    else {
      for (const [cellKey, refs] of Object.entries(tokens.perCellEntries))
        entries[cellKey] = { tokensUsed: refs }
    }
    variants = { axes, entries }
  }

  // Sort top-level by (property, tokenName, nodeName ?? '') per Determinism Invariant #3.
  const tokensUsed = [...tokens.flat].sort((a, b) => {
    const pc = a.property < b.property ? -1 : a.property > b.property ? 1 : 0
    if (pc !== 0)
      return pc
    const tc = a.tokenName < b.tokenName ? -1 : a.tokenName > b.tokenName ? 1 : 0
    if (tc !== 0)
      return tc
    const an = a.nodeName ?? ''
    const bn = b.nodeName ?? ''
    return an < bn ? -1 : an > bn ? 1 : 0
  })

  return { variants, props, tokensUsed }
}
