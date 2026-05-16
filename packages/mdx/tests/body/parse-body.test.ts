/**
 * Round-trip body parser property test (Phase 08.5 Plan 01 Task 3 —
 * D8.5-17 / D8.5-18 / ROADMAP success #6).
 *
 * Loops over every IR fixture under `tests/fixtures/ir/*.ts` (the 7 unit
 * fixtures consumed by `render.test.ts` plus the new `all-axes-no-info`
 * synthetic fixture authored in Task 1 plus the multi-component fixture).
 * For each fixture: render the Component to MDX via the production
 * `renderComponent` pipeline, then parse the body back and assert deep
 * equality against the IR fixture's source fields.
 *
 * Format-flag selection (Plan 08.5-04 sub-commit B / D8.5-15b data-contract
 * resolution): variant-set fixtures whose rendered output may carry
 * `*Tokens do not vary by \`A\`.*` suppression notes (those with populated
 * per-cell `variants.entries[*].tokensUsed`) use `format: 'lean'` so the
 * parser broadcasts the notes back across the suppressed axes' values.
 * Atomic-path (variant-less, or variant-set with empty per-cell tokens)
 * fixtures stay on `format: 'legacy'` until Plan 05 owns the full lean-flip
 * for atomic-path Props/Tokens.
 *
 * Plan 01 / Wave 1 historic strategy (Pitfall 6): `format: 'legacy'`
 * matched the CURRENT post-08.4 output shape (4-col Props table;
 * `#nodeId`-bearing names; `**Color**`/`**Other**` token group headers;
 * `## Source` block present). Waves 2-5 progressively swap to `'lean'`;
 * this wave (4) flips the variant-set fixtures only.
 *
 * Variant-set fixtures (`multi-axis-button.ts`, `all-axes-no-info.ts`)
 * carry per-cell tokens in `variants.entries[*].tokensUsed` but the
 * top-level `Component.tokensUsed` may be empty (`multi-axis-button.ts`).
 * For these, the expected top-level union is computed from the dedup-union
 * of per-cell entries (matching what the body actually emits).
 */
import type { Component, TokenReference } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { renderComponent } from '../../src/render.js'
import { allAxesNoInfo } from '../fixtures/ir/all-axes-no-info.js'
import { avatar } from '../fixtures/ir/avatar.js'
import { distributionCard } from '../fixtures/ir/distribution-card.js'
import { headerMobile } from '../fixtures/ir/header-mobile.js'
import { multiAxisButton } from '../fixtures/ir/multi-axis-button.js'
import { multiComponent } from '../fixtures/ir/multi-component.js'
import { sectionDarkCtaCard } from '../fixtures/ir/section-dark-cta-card.js'
import { singleButtonWithNotes } from '../fixtures/ir/single-button-with-notes.js'
import { singleButtonWithoutNotes } from '../fixtures/ir/single-button-without-notes.js'
import { singleButton } from '../fixtures/ir/single-button.js'
import { slotWithNodeId } from '../fixtures/ir/slot-with-nodeid.js'
import { withPulledAt } from '../fixtures/ir/with-pulledat.js'
import { parseBody, ParseBodyError } from '../helpers/parse-body.js'

/**
 * Compute the expected top-level `tokensUsed` for a Component. For atomic
 * Components (no per-cell entries with tokens), this is `c.tokensUsed`
 * post-stripForEmit (already sorted by triple). For variant-set Components
 * with populated `entries[*].tokensUsed`, this is the dedup-union of all
 * per-cell tokens — matching the body's nested-layout emission that the
 * parser reads back.
 */
function expectedTopLevelTokens(c: Component): TokenReference[] {
  const cellTokens: TokenReference[] = []
  if (c.variants !== null) {
    for (const entry of Object.values(c.variants.entries)) {
      const tu = entry.tokensUsed
      if (tu !== undefined)
        cellTokens.push(...tu)
    }
  }
  // Use per-cell union when at least one cell carries tokens; else top-level.
  const source = cellTokens.length > 0 ? cellTokens : c.tokensUsed
  const seen = new Set<string>()
  const deduped: TokenReference[] = []
  for (const r of source) {
    const key = `${r.property} ${r.tokenName} ${r.nodeName ?? ''}`
    if (seen.has(key))
      continue
    seen.add(key)
    deduped.push(r)
  }
  return deduped.sort((a, b) => {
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
}

/**
 * Compute the expected `variants` reconstruction for a Component as the
 * parser will see it. The parser only carries per-cell `tokensUsed` in
 * `entries[*]` (the body doesn't emit other fields per-cell in legacy or
 * lean). The IR's `entries` may carry richer per-cell fields (e.g.
 * `description` in single-button.ts) which the body's `## Variants` table
 * cannot represent — those non-token fields are dropped at parse time
 * because the body simply doesn't render them. So when computing the
 * expected `entries` we keep only `tokensUsed` cells.
 */
function expectedVariants(c: Component): Component['variants'] {
  if (c.variants === null)
    return null
  const expectedEntries: NonNullable<Component['variants']>['entries'] = {}
  for (const [cellKey, entry] of Object.entries(c.variants.entries)) {
    const tu = entry.tokensUsed
    if (tu !== undefined && tu.length > 0)
      expectedEntries[cellKey] = { tokensUsed: tu }
  }
  return { axes: c.variants.axes, entries: expectedEntries }
}

const fixtures: Record<string, unknown> = {
  avatar,
  'distribution-card': distributionCard,
  'header-mobile': headerMobile,
  'multi-axis-button': multiAxisButton,
  'section-dark-cta-card': sectionDarkCtaCard,
  'single-button': singleButton,
  'single-button-with-notes': singleButtonWithNotes,
  'single-button-without-notes': singleButtonWithoutNotes,
  'slot-with-nodeid': slotWithNodeId,
  'with-pulledat': withPulledAt,
  'all-axes-no-info': allAxesNoInfo,
}

/**
 * Normalize text-prop defaults for round-trip comparison. The renderer treats
 * `undefined` and `''` text defaults IDENTICALLY (both produce empty cell
 * `""` in the Props table); the parser cannot distinguish them on the way
 * back. Force-normalize both sides to `default: ''` so the round-trip is
 * meaningfully testable. Boolean and instanceSwap defaults are unaffected.
 */
function normalizeProps(props: Component['props']): Component['props'] {
  return props.map((p) => {
    if (p.kind === 'text')
      return { kind: 'text', name: p.name, default: p.default ?? '' }
    return p
  })
}

/**
 * Plan 08.5-05 (D8.5-08 / D8.5-14 / D8.5-16) — Plan 05 LANDS the lean-flip
 * for atomic-path Props + variant-set Tokens. After Plan 05 every unit
 * fixture renders the 3-col Props table with interleaved `- allowed:`
 * sub-bullets, so the parser MUST be invoked with `format: 'lean'` for
 * every Component in the round-trip loop (atomic AND variant-set).
 *
 * The function is retained (rather than inlining `'lean'`) so the malformed
 * error-path tests below can still demonstrate `'legacy'` parse calls
 * against hand-built fixtures that intentionally exercise the old 4-col
 * shape — those tests pass an explicit `{ format: 'legacy' }`.
 *
 * History: Plan 08.5-04 sub-commit B / D8.5-15b introduced this helper to
 * branch variant-set vs. atomic; Plan 08.5-05 unconditionally returns
 * `'lean'` after the atomic-path Props/Tokens both moved to the lean
 * shape via `tables.ts` (Plan 05) + `compose.ts` (Plan 04).
 */
function selectParseFormat(_c: Component): 'legacy' | 'lean' {
  return 'lean'
}

describe('round-trip body parser (D8.5-17 / D8.5-18 / ROADMAP #6)', () => {
  for (const [fixtureName, irFixture] of Object.entries(fixtures)) {
    it(`round-trips ${fixtureName} losslessly`, () => {
      const stripped = stripForEmit(irFixture as any)
      const c = stripped.components[0]!
      const rendered = renderComponent({
        component: c,
        source: stripped.source,
        schemaVersion: 1,
      })
      const parsed = parseBody(rendered.fileContent, { format: selectParseFormat(c) })
      // variants matrix shape preserved (entries restricted to token-bearing cells —
      // non-token fields like `description` aren't carried through the body).
      expect(parsed.variants).toEqual(expectedVariants(c))
      // props equal IR after stripping `#nodeId` from IR Prop.name and
      // normalizing text-default ambiguity (idempotent in lean —
      // Determinism Invariant #8).
      const expectedProps = normalizeProps(c.props.map(p => ({ ...p, name: p.name.replace(/#.*$/, '') })))
      expect(normalizeProps(parsed.props)).toEqual(expectedProps)
      // tokensUsed: dedup-union of (per-cell when variant-set with tokens) OR top-level.
      expect(parsed.tokensUsed).toEqual(expectedTopLevelTokens(c))
    })
  }

  it('multi-component fixture — round-trips each component losslessly', () => {
    const stripped = stripForEmit(multiComponent)
    for (const c of stripped.components) {
      const rendered = renderComponent({
        component: c,
        source: stripped.source,
        schemaVersion: 1,
      })
      const parsed = parseBody(rendered.fileContent, { format: selectParseFormat(c) })
      expect(parsed.variants).toEqual(expectedVariants(c))
      const expectedProps = normalizeProps(c.props.map(p => ({ ...p, name: p.name.replace(/#.*$/, '') })))
      expect(normalizeProps(parsed.props)).toEqual(expectedProps)
      expect(parsed.tokensUsed).toEqual(expectedTopLevelTokens(c))
    }
  })

  it('all-axes-no-info — round-trip preserves variants matrix shape', () => {
    const stripped = stripForEmit(allAxesNoInfo)
    const c = stripped.components[0]!
    const rendered = renderComponent({
      component: c,
      source: stripped.source,
      schemaVersion: 1,
    })
    // All-axes-no-info is the canonical variant-set fixture with no-info
    // axis suppression → MUST be parsed with format: 'lean' so the parser
    // broadcasts `*Tokens do not vary by ...*` notes back across both axes.
    const parsed = parseBody(rendered.fileContent, { format: 'lean' })
    // Both axes present with their original value arrays.
    expect(parsed.variants).not.toBeNull()
    expect(parsed.variants!.axes).toHaveLength(2)
    expect(parsed.variants!.axes[0]!.name).toBe('mode')
    expect(parsed.variants!.axes[0]!.values).toEqual(['light', 'dark'])
    expect(parsed.variants!.axes[1]!.name).toBe('density')
    expect(parsed.variants!.axes[1]!.values).toEqual(['compact', 'comfortable'])
  })

  it('parser throws ParseBodyError on missing frontmatter delimiter', () => {
    expect(() => parseBody('no delimiter here')).toThrow(ParseBodyError)
    expect(() => parseBody('no delimiter here')).toThrow(/frontmatter delimiter missing/)
  })

  it('parser throws ParseBodyError on malformed props table', () => {
    // Frontmatter present, `## Props` header present, but separator row missing.
    const mdx = `---\nfoo: bar\n---\n\n## Props\n\n| name | kind | default | allowed |\n| a | text |  | — |\n`
    expect(() => parseBody(mdx, { format: 'legacy' })).toThrow(ParseBodyError)
    expect(() => parseBody(mdx, { format: 'legacy' })).toThrow(/props table malformed/)
  })

  it('parser throws ParseBodyError on malformed variants table', () => {
    const mdx = `---\nfoo: bar\n---\n\n## Variants\n\n| foo | bar | baz |\n| --- | --- | --- |\n| a | b | c |\n`
    expect(() => parseBody(mdx, { format: 'legacy' })).toThrow(ParseBodyError)
    expect(() => parseBody(mdx, { format: 'legacy' })).toThrow(/variants table malformed/)
  })

  it('parser throws ParseBodyError on unrecognized token bullet shape', () => {
    const mdx = `---\nfoo: bar\n---\n\n## Tokens\n\n- this is not a valid token bullet\n`
    expect(() => parseBody(mdx, { format: 'legacy' })).toThrow(ParseBodyError)
    expect(() => parseBody(mdx, { format: 'legacy' })).toThrow(/unrecognized token bullet shape/)
  })

  it('wR-02 (REVIEW) — broadcastSuppressedAxes produces independent tokensUsed arrays per cell', () => {
    // Phase 08.5 REVIEW WR-02: when an axis is no-info-suppressed, the
    // renderer drops `### axis=value` headings for it and emits
    // `*Tokens do not vary by \`A\`.*`. The parser's
    // `broadcastSuppressedAxes` then duplicates the surviving-axes cellKey
    // refs across every value of the suppressed axis. Before the fix, the
    // SAME TokenReference[] array was aliased to multiple full-axis
    // cellKeys — a caller mutating one would silently mutate every
    // broadcast sibling. The fix shallow-copies the refs array per
    // expansion. This test guards against reintroducing the alias.
    const stripped = stripForEmit(allAxesNoInfo)
    const c = stripped.components[0]!
    const rendered = renderComponent({
      component: c,
      source: stripped.source,
      schemaVersion: 1,
    })
    const parsed = parseBody(rendered.fileContent, { format: 'lean' })
    expect(parsed.variants).not.toBeNull()
    const entries = parsed.variants!.entries
    const cellKeys = Object.keys(entries)
    // All-axes-no-info fixture has 2 axes × 2 values × 2 values = 4 broadcast cells.
    expect(cellKeys.length).toBeGreaterThanOrEqual(2)
    // Each cell's `tokensUsed` array must be a DISTINCT object reference
    // — a strict identity check across the cartesian of cells.
    for (let i = 0; i < cellKeys.length; i++) {
      for (let j = i + 1; j < cellKeys.length; j++) {
        const arrA = entries[cellKeys[i]!]!.tokensUsed
        const arrB = entries[cellKeys[j]!]!.tokensUsed
        // `Object.is` rules out the aliasing footgun directly.
        expect(Object.is(arrA, arrB)).toBe(false)
      }
    }
  })

  it('determinism — re-parse produces deep-equal output', () => {
    const stripped = stripForEmit(singleButton)
    const c = stripped.components[0]!
    const rendered = renderComponent({
      component: c,
      source: stripped.source,
      schemaVersion: 1,
    })
    // Plan 08.5-05: unit fixtures now render in lean shape (3-col Props
    // + interleaved sub-bullets); parse with `'lean'` to match.
    const a = parseBody(rendered.fileContent, { format: 'lean' })
    const b = parseBody(rendered.fileContent, { format: 'lean' })
    expect(a).toEqual(b)
  })
})
