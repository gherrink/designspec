import { describe, expect, it } from 'vitest'
import { composeBody } from '../../src/body/compose.js'
import { DELIMITER_END, DELIMITER_START } from '../../src/body/delimiter.js'
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { allAxesNoInfo } from '../fixtures/ir/all-axes-no-info.js'
import { geometryBound } from '../fixtures/ir/geometry-bound.js'
import { multiAxisButton } from '../fixtures/ir/multi-axis-button.js'
import { singleButtonWithNotes } from '../fixtures/ir/single-button-with-notes.js'
import { singleButtonWithoutNotes } from '../fixtures/ir/single-button-without-notes.js'
import { singleButton } from '../fixtures/ir/single-button.js'

const stripped = stripForEmit(singleButton)
const button = stripped.components.find(c => c.name === 'Button')!
const strippedWithNotes = stripForEmit(singleButtonWithNotes)
const stripWithNotes = strippedWithNotes.components[0]!
const strippedNoNotes = stripForEmit(singleButtonWithoutNotes)
const stripNoNotes = strippedNoNotes.components[0]!
const empty = {
  id: 'x',
  name: 'Empty',
  source: { figmaKey: 'k', figmaName: 'Empty', nodeId: '0:1' },
  props: [],
  slots: [],
  tokensUsed: [],
  variants: null,
  notes: [],
  // Phase 08.2 / Plan 05 (D-01): tree REQUIRED on SerializableComponent;
  // composition REMOVED. Atomic empty-children root per Pitfall 6.
  tree: { kind: 'element' as const, id: '0:1', name: 'Empty', children: [] },
} as typeof button

describe('composeBody (D8-12 / D8-17 / D8-18 / D8-31)', () => {
  it('test 1 — description present + first run (CR-01: body starts with H1 heading then description)', () => {
    const r = composeBody({
      description: 'Primary call-to-action button.',
      component: button,
      source: stripped.source,
      schemaVersion: 1,
    })
    // ADR-0008 § Body shape (lines 99-104): body opens with `# {Component.name}`
    // H1, then a blank line, then the description verbatim.
    expect(r.body.startsWith(`# ${button.name}\n\nPrimary call-to-action button.`)).toBe(true)
    expect(r.body).toContain(DELIMITER_START)
    expect(r.body).toContain(DELIMITER_END)
  })
  it('test 2 — description absent (CR-01: body still starts with H1 heading)', () => {
    const r = composeBody({ component: button, source: stripped.source, schemaVersion: 1 })
    // No description → body opens with `# {Component.name}`, then a blank
    // line, then the delimiter (no orphan description line).
    expect(r.body.startsWith(`# ${button.name}\n\n${DELIMITER_START}`)).toBe(true)
  })
  it('test 3 — notes present, INSIDE delimiters, in order', () => {
    const r = composeBody({
      component: stripWithNotes,
      source: strippedWithNotes.source,
      schemaVersion: 1,
    })
    const start = r.body.indexOf(DELIMITER_START)
    const end = r.body.indexOf(DELIMITER_END)
    const notesIdx = r.body.indexOf('## Notes')
    expect(notesIdx).toBeGreaterThan(start)
    expect(notesIdx).toBeLessThan(end)
    expect(r.body.indexOf('Zebra:')).toBeLessThan(r.body.indexOf('Apple:'))
    expect(r.body.indexOf('Apple:')).toBeLessThan(r.body.indexOf('Mango:'))
  })
  it('test 4 — notes empty omits ## Notes section', () => {
    const r = composeBody({
      component: stripNoNotes,
      source: strippedNoNotes.source,
      schemaVersion: 1,
    })
    expect(r.body).not.toContain('## Notes')
  })
  it('test 5 — existing file with delimiters preserves user prose', () => {
    const existing = `User intro\n${DELIMITER_START}\nOLD\n${DELIMITER_END}\nUser outro`
    const r = composeBody({
      description: 'desc',
      component: button,
      source: stripped.source,
      schemaVersion: 1,
      existingFile: existing,
    })
    expect(r.refusedOverwrite).toBe(false)
    expect(r.body).toContain('User intro')
    expect(r.body).toContain('User outro')
    expect(r.body).not.toContain('OLD')
  })
  it('test 6 — existing file missing end delimiter → refusedOverwrite + warn', () => {
    const existing = `${DELIMITER_START}\nUnclosed`
    const r = composeBody({
      component: button,
      source: stripped.source,
      schemaVersion: 1,
      existingFile: existing,
    })
    expect(r.refusedOverwrite).toBe(true)
    expect(r.issues.some(i => i.severity === 'warn')).toBe(true)
  })
  it('test 7 — T-5-02: description contains literal delimiter → warn but proceed', () => {
    const r = composeBody({
      description: `Sneaky: ${DELIMITER_START} embedded`,
      component: button,
      source: stripped.source,
      schemaVersion: 1,
    })
    expect(r.refusedOverwrite).toBe(false)
    const reservedWarn = r.issues.find(i => /reserved delimiter/i.test(i.message))
    expect(reservedWarn).toBeDefined()
    expect(reservedWarn?.severity).toBe('warn')
    expect(reservedWarn?.location?.componentName).toBe('Button')
  })
  it('test 8 — empty component still emits delimited block; no ## Source (D8.5-11)', () => {
    const r = composeBody({ component: empty, source: stripped.source, schemaVersion: 1 })
    expect(r.body).toContain(DELIMITER_START)
    expect(r.body).toContain(DELIMITER_END)
    // No variants / props / slots / tokens / notes / source sections.
    expect(r.body).not.toContain('## Variants')
    expect(r.body).not.toContain('## Props')
    expect(r.body).not.toContain('## Slots')
    expect(r.body).not.toContain('## Tokens')
    expect(r.body).not.toContain('## Notes')
    // Phase 08.5 D8.5-11: `## Source` block REMOVED from body entirely;
    // provenance moved to frontmatter (`designspec.generator` + source block).
    expect(r.body).not.toContain('## Source')
    // ## Schematic ALWAYS renders (D8-12) — atomic empty-children root yields
    // a single self-closing tag.
    expect(r.body).toContain('## Schematic')
  })
  it('test 9 — return shape', () => {
    const r = composeBody({ component: button, source: stripped.source, schemaVersion: 1 })
    expect(typeof r.body).toBe('string')
    expect(Array.isArray(r.issues)).toBe(true)
    expect(typeof r.refusedOverwrite).toBe('boolean')
    for (const i of r.issues)
      expect((i as unknown as Record<string, unknown>).source).toBeUndefined()
  })
  it('test 10 — reference block ordering: Schematic → Variants → Props → Slots → Tokens → Notes (D8.5-04 / D8.5-11)', () => {
    const r2 = composeBody({ component: button, source: stripped.source, schemaVersion: 1 })
    const idx = (s: string) => r2.body.indexOf(s)
    const schematicIdx = idx('## Schematic')
    const variantsIdx = idx('## Variants')
    const propsIdx = idx('## Props')
    const slotsIdx = idx('## Slots')
    const tokensIdx = idx('## Tokens')
    const notesIdx = idx('## Notes')
    // All sections present in the single-button fixture (it has variants /
    // props / slots / tokens / notes). `## Source` removed per D8.5-11.
    expect(schematicIdx).toBeGreaterThan(-1)
    expect(variantsIdx).toBeGreaterThan(-1)
    expect(propsIdx).toBeGreaterThan(-1)
    expect(slotsIdx).toBeGreaterThan(-1)
    expect(tokensIdx).toBeGreaterThan(-1)
    expect(notesIdx).toBeGreaterThan(-1)
    expect(r2.body).not.toContain('## Source')
    // Strict order — sequence ends at `## Notes`.
    expect(schematicIdx).toBeLessThan(variantsIdx)
    expect(variantsIdx).toBeLessThan(propsIdx)
    expect(propsIdx).toBeLessThan(slotsIdx)
    expect(slotsIdx).toBeLessThan(tokensIdx)
    expect(tokensIdx).toBeLessThan(notesIdx)
  })
  it('test 11 — no ## Source section in body (D8.5-11); every other non-empty section heading still emits', () => {
    const r = composeBody({ component: button, source: stripped.source, schemaVersion: 1 })
    // Every non-empty section heading must appear except `## Source` (D8.5-11).
    expect(r.body).toMatch(/^## Schematic$/m)
    expect(r.body).toMatch(/^## Variants$/m)
    expect(r.body).toMatch(/^## Props$/m)
    expect(r.body).toMatch(/^## Slots$/m)
    expect(r.body).toMatch(/^## Tokens$/m)
    expect(r.body).toMatch(/^## Notes$/m)
    expect(r.body).not.toMatch(/^## Source$/m)
  })
  it('test 12 — omit-empty body: empty slots → no ## Slots heading (D8-12 / D8.5-11)', () => {
    // stripNoNotes fixture has props=[], slots=[], tokens=[], variants populated, notes=[].
    const r = composeBody({
      component: stripNoNotes,
      source: strippedNoNotes.source,
      schemaVersion: 1,
    })
    expect(r.body).not.toContain('## Slots')
    expect(r.body).not.toContain('## Props')
    expect(r.body).not.toContain('## Tokens')
    expect(r.body).not.toContain('## Notes')
    // ## Variants is non-empty in this fixture so it renders.
    expect(r.body).toContain('## Variants')
    // ## Schematic always renders. `## Source` removed per D8.5-11.
    expect(r.body).toContain('## Schematic')
    expect(r.body).not.toContain('## Source')
  })
  it('test 2b — WR-03 (REVIEW): empty-string description is byte-identical to undefined description', () => {
    // Phase 08.5 REVIEW WR-03: the description-emission template previously
    // distinguished `undefined` from `''`. For `description: ''`, the branch
    // fired (`''` is `!== undefined`), `''.replace(/\s+$/, '')` returned `''`,
    // and the template appended `\n\n` — producing a stray triple-newline
    // run between H1 and the delimiter
    // (`# Name\n\n\n\n<!-- … -->` instead of `# Name\n\n<!-- … -->`).
    // The fix collapses empty-after-trim to the `undefined` path. Assert
    // byte-for-byte equality between the two inputs.
    const r1 = composeBody({ description: '', component: button, source: stripped.source, schemaVersion: 1 })
    const r2 = composeBody({ component: button, source: stripped.source, schemaVersion: 1 })
    expect(r1.body).toBe(r2.body)
    // Sanity: the opening sequence must NOT have triple newlines anywhere.
    expect(r1.body.startsWith(`# ${button.name}\n\n${DELIMITER_START}`)).toBe(true)
    expect(r1.body).not.toMatch(/\n{3,}/)
  })
  it('test 2c — WR-03 (REVIEW): whitespace-only description is byte-identical to undefined description', () => {
    // Trailing-only whitespace MUST also collapse — the trim leaves an empty
    // string, and the fix gate on `length > 0` short-circuits the block.
    const r1 = composeBody({ description: '   \n  \n', component: button, source: stripped.source, schemaVersion: 1 })
    const r2 = composeBody({ component: button, source: stripped.source, schemaVersion: 1 })
    expect(r1.body).toBe(r2.body)
  })
  it('test 12b — CR-01 (REVIEW): all-Cosmetic-B-filtered props omits ## Props heading entirely (byte-stability with `props: []`)', () => {
    // Phase 08.5 REVIEW CR-01: when every entry in `component.props` is the
    // uninformative `instanceSwap` shape (empty `allowedComponents` AND no
    // `default`), `renderPropsTable` returns ''. The composer must gate on
    // the renderer's output rather than the raw IR-array length — otherwise
    // a stray `## Props\n\n` heading lands in the delimited region and
    // diverges from the `props: []` body byte-for-byte (Determinism Invariant
    // / CON-mdx-stability-rules).
    const filteredProp = {
      ...empty,
      props: [
        { kind: 'instanceSwap' as const, name: 'icon', allowedComponents: [] },
      ],
    } as typeof button
    const filteredBody = composeBody({ component: filteredProp, source: stripped.source, schemaVersion: 1 }).body
    const emptyBody = composeBody({ component: empty, source: stripped.source, schemaVersion: 1 }).body
    // No heading.
    expect(filteredBody).not.toContain('## Props')
    // Byte-for-byte equality with the no-props baseline (the WHOLE point of
    // the contract — IR mutations that lose all rendered content must not
    // change the body output).
    expect(filteredBody).toBe(emptyBody)
  })
  it('test 13 — schematic fenced as ```xml; body no longer carries `Generated by` (Wave 2 moved it to FM; D8.5-11 drops the block)', () => {
    const r = composeBody({ component: button, source: stripped.source, schemaVersion: 1 })
    // Fenced xml block exists.
    expect(r.body).toContain('```xml')
    expect(r.body).toContain('```\n')
    // Phase 08.5 D8.5-09/D8.5-11: the `Generated by ...` line was the third
    // bullet of `## Source`; Wave 2 moved provenance to the frontmatter
    // `designspec.generator` key, and Wave 3 dropped the body block entirely.
    // WR-04 substring scan stays intact (covered by tests 14-26 below);
    // delivery body fields (slot / variant / prop / token names + values) still
    // flow into the delimited region via tables/schematic renderers.
    expect(r.body).not.toMatch(/Generated by `designspec`/)
  })

  // ---------------------------------------------------------------------------
  // Phase 08.6 / Plan 06 (D8.6-08 / REQ-4 / REQ-8) — `## Geometry` section
  // wiring into `composeBody`. The new section MUST land STRICTLY between
  // `## Slots` and `## Tokens` when populated, AND MUST be omitted entirely
  // when `renderGeometryBlock(component)` returns '' (ADR-0012 omit-empty
  // gate analog to the existing Slots / Props / Tokens guards).
  // ---------------------------------------------------------------------------
  describe('composeBody — Phase 08.6 Geometry section wiring (REQ-4 / REQ-8)', () => {
    /**
     * Build a SerializableComponent shaped like `empty` above but with:
     *   - slots populated (so `## Slots` heading renders),
     *   - tokensUsed populated (so `## Tokens` heading renders),
     *   - tree.style populated (so `renderGeometryBlock` returns non-empty).
     * The three sections together let the test pin the `## Slots` <
     * `## Geometry` < `## Tokens` order assertion without depending on
     * other H2 sections.
     */
    function makeGeometryComponent(overrides: Partial<typeof button> = {}): typeof button {
      return {
        id: 'g',
        name: 'Geom',
        source: { figmaKey: 'k', figmaName: 'Geom', nodeId: '0:1' },
        props: [],
        slots: [
          {
            name: 'content',
            preferredComponents: [],
            hasDefaultContent: false,
          },
        ],
        tokensUsed: [
          { property: 'background', tokenName: 'color.brand.primary' },
        ],
        variants: null,
        notes: [],
        tree: {
          kind: 'element' as const,
          id: '0:1',
          name: 'Geom',
          children: [],
          style: {
            radius: { token: 'radius.button' },
            gap: { value: 8 },
          },
        },
        ...overrides,
      } as typeof button
    }

    it('test 28 — section order: `## Slots` < `## Geometry` < `## Tokens` when geometry is populated (REQ-4)', () => {
      const c = makeGeometryComponent()
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      const slotsIdx = r.body.indexOf('## Slots')
      const geometryIdx = r.body.indexOf('## Geometry')
      const tokensIdx = r.body.indexOf('## Tokens')
      // All three sections present.
      expect(slotsIdx).toBeGreaterThan(-1)
      expect(geometryIdx).toBeGreaterThan(-1)
      expect(tokensIdx).toBeGreaterThan(-1)
      // STRICT order — `## Geometry` between `## Slots` and `## Tokens`.
      expect(slotsIdx).toBeLessThan(geometryIdx)
      expect(geometryIdx).toBeLessThan(tokensIdx)
    })

    it('test 29 — `## Geometry` omitted entirely when renderGeometryBlock returns empty (REQ-8 omit-empty gate)', () => {
      // tree.style undefined → renderGeometryBlock returns ''. Slots + tokens
      // populated so the surrounding sections still render.
      const c = makeGeometryComponent({
        tree: { kind: 'element' as const, id: '0:1', name: 'Geom', children: [] },
      })
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      // Slots + Tokens still render (sanity check the fixture).
      expect(r.body).toContain('## Slots')
      expect(r.body).toContain('## Tokens')
      // No `## Geometry` heading.
      expect(r.body).not.toContain('## Geometry')
    })

    // -----------------------------------------------------------------------
    // Phase 08.6 / Plan 07 IT-5 — end-to-end composeBody with the
    // geometry-bound D8.6-09 fixture. The fixture's atomic Component has
    // tree.style populated entirely via tokens; composeBody MUST emit `##
    // Geometry` in the body. Slots / Tokens are empty for this fixture so
    // we only assert `## Geometry` presence — the section-order assertion is
    // covered by test 28 above using makeGeometryComponent().
    // -----------------------------------------------------------------------
    it('iT-5 (geometry-bound integration): composeBody emits `## Geometry` with token names for D8.6-09 fixture (REQ-4)', () => {
      const strippedFx = stripForEmit(geometryBound)
      const c = strippedFx.components[0]!
      const r = composeBody({ component: c, source: strippedFx.source, schemaVersion: 1 })
      // Geometry section present.
      expect(r.body).toContain('## Geometry')
      // Token names render inside the body (bare, no `*(literal)*` flag).
      expect(r.body).toContain('radius.button')
      expect(r.body).toContain('border.width.s')
      // No `*(literal)*` flag in the rendered Geometry block for this fixture.
      const geomStart = r.body.indexOf('## Geometry')
      const afterGeom = r.body.slice(geomStart)
      const nextH2 = afterGeom.slice('## Geometry'.length).search(/\n## /)
      const geomSlice = nextH2 === -1 ? afterGeom : afterGeom.slice(0, nextH2 + '## Geometry'.length)
      expect(geomSlice).not.toContain('*(literal)*')
    })
  })

  // ---------------------------------------------------------------------------
  // Phase 08.5 / Plan 04 Task 1 (D8.5-06 / D8.5-15a) — atomic-path Tokens
  // section is now a flat bullet list (no `**Color**` / `**Other**` group
  // headers); order matches stripForEmit's three-tuple pre-sort
  // `(property, tokenName, nodeName ?? '')`.
  // ---------------------------------------------------------------------------
  describe('atomic-path Tokens flat list (Plan 08.5-04 sub-commit A — D8.5-06 / D8.5-15a)', () => {
    /** Slice the `## Tokens` section body (between `## Tokens` and the next `##`/end-delimiter). */
    function tokensSlice(body: string): string {
      const start = body.indexOf('## Tokens')
      if (start === -1)
        return ''
      const rest = body.slice(start + '## Tokens'.length)
      // Next H2 OR end-delimiter — whichever comes first.
      const nextH2 = rest.search(/\n## /)
      const endDelim = rest.indexOf('<!-- designspec:reference:end -->')
      const candidates = [nextH2, endDelim].filter(i => i !== -1)
      const end = candidates.length > 0 ? Math.min(...candidates) : rest.length
      return rest.slice(0, end)
    }

    it('test 27 — atomic-path Tokens section is a FLAT bullet list (no `**Color**`/`**Other**` group headers; D8.5-06)', () => {
      // stripForEmit pre-sorts tokensUsed by (property, tokenName, nodeName ?? '').
      // After strip, the order is: background → border → color (alphabetical on property).
      const stripped = stripForEmit({
        source: {
          fileId: 'f',
          fileName: 'f',
          fileVersion: '1',
          pulledAt: '2026-05-16T00:00:00.000Z',
          designspecVersion: '0.0.0-test',
        },
        tokens: [],
        components: [
          {
            id: 'flat',
            name: 'FlatTokens',
            source: { figmaKey: 'k', figmaName: 'FlatTokens', nodeId: '0:1' },
            props: [],
            slots: [],
            tokensUsed: [
              { property: 'color', tokenName: 'label.primary' },
              { property: 'background', tokenName: 'surface.base' },
              { property: 'border', tokenName: 'action.text' },
            ],
            variants: null,
            notes: [],
            tree: { kind: 'element', id: '0:1', name: 'FlatTokens', children: [] },
          },
        ],
      } as any)
      const c = stripped.components[0]!
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      const slice = tokensSlice(r.body)
      // No bucket group headers anywhere in the Tokens section.
      expect(slice).not.toMatch(/^\*\*Color\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Spacing\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Typography\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Border\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Effect\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Other\*\*$/m)
      // All three bullets present, in stripForEmit pre-sort order
      // (property → tokenName → nodeName ?? '').
      const bgIdx = slice.indexOf('- `background` → `surface.base`')
      const borderIdx = slice.indexOf('- `border` → `action.text`')
      const colorIdx = slice.indexOf('- `color` → `label.primary`')
      expect(bgIdx).toBeGreaterThan(-1)
      expect(borderIdx).toBeGreaterThan(-1)
      expect(colorIdx).toBeGreaterThan(-1)
      expect(bgIdx).toBeLessThan(borderIdx)
      expect(borderIdx).toBeLessThan(colorIdx)
    })

    it('test 28 — atomic-path order matches stripForEmit three-tuple pre-sort `(property, tokenName, nodeName ?? \'\')` (D8.5-15 / Pitfall 5)', () => {
      // Two refs with the same `property` (`border`) but different `tokenName`
      // — order matches stripForEmit pre-sort (property tied → tokenName
      // ASCII). NOT a nodeName-secondary order.
      const stripped = stripForEmit({
        source: {
          fileId: 'f',
          fileName: 'f',
          fileVersion: '1',
          pulledAt: '2026-05-16T00:00:00.000Z',
          designspecVersion: '0.0.0-test',
        },
        tokens: [],
        components: [
          {
            id: 'flat',
            name: 'FlatTokens',
            source: { figmaKey: 'k', figmaName: 'FlatTokens', nodeId: '0:1' },
            props: [],
            slots: [],
            tokensUsed: [
              // Insertion order — render order must reflect strip pre-sort, not insertion.
              { property: 'border', tokenName: 'action.text', nodeName: 'shape' },
              { property: 'border', tokenName: 'action.background' },
            ],
            variants: null,
            notes: [],
            tree: { kind: 'element', id: '0:1', name: 'FlatTokens', children: [] },
          },
        ],
      } as any)
      const c = stripped.components[0]!
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      const slice = tokensSlice(r.body)
      // ASCII pre-sort: 'action.background' < 'action.text' on tokenName, so
      // the bare bullet must precede the parenthesized one.
      const bareIdx = slice.indexOf('- `border` → `action.background`')
      const parenIdx = slice.indexOf('- `border` (`shape`) → `action.text`')
      expect(bareIdx).toBeGreaterThan(-1)
      expect(parenIdx).toBeGreaterThan(-1)
      expect(bareIdx).toBeLessThan(parenIdx)
      // Sanity: the nodeName-bearing ref is NOT promoted ahead of its same-property,
      // ASCII-smaller-tokenName sibling (the canonical Pitfall 5 trap).
    })

    it('test 29 — first-segment bucketing module is gone; atomic-path no longer references `**`-wrapped group labels for any input', () => {
      // Any combination of token names — including ones that previously fell
      // under `**Other**` (no first-segment match) — must render flat.
      const stripped = stripForEmit({
        source: {
          fileId: 'f',
          fileName: 'f',
          fileVersion: '1',
          pulledAt: '2026-05-16T00:00:00.000Z',
          designspecVersion: '0.0.0-test',
        },
        tokens: [],
        components: [
          {
            id: 'misc',
            name: 'MiscTokens',
            source: { figmaKey: 'k', figmaName: 'MiscTokens', nodeId: '0:1' },
            props: [],
            slots: [],
            tokensUsed: [
              { property: 'fill', tokenName: 'weird.thing' }, // would have been `**Other**`
              { property: 'corner', tokenName: 'radius.md' }, // would have been `**Border**`
            ],
            variants: null,
            notes: [],
            tree: { kind: 'element', id: '0:1', name: 'MiscTokens', children: [] },
          },
        ],
      } as any)
      const c = stripped.components[0]!
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      const slice = tokensSlice(r.body)
      expect(slice).not.toContain('**Other**')
      expect(slice).not.toContain('**Border**')
    })
  })

  // ---------------------------------------------------------------------------
  // Phase 08.5 / Plan 04 Task 2 (D8.5-03 / D8.5-15b) — variant-set Tokens
  // section suppresses no-info axes; emits `*Tokens do not vary by \`A\`.*`
  // notes BEFORE surviving headings, in axis-index order.
  //
  // Predicate uses set equality on `(property, tokenName, nodeName ?? '')`
  // triple-tuple keys (NOT deep-object equality — Anti-pattern Avoidance,
  // RESEARCH §3).
  // ---------------------------------------------------------------------------
  describe('variant-set Tokens no-info axis suppression (Plan 08.5-04 sub-commit B — D8.5-03 / D8.5-15b)', () => {
    /** Slice the `## Tokens` section body (between `## Tokens` and the next `##`/end-delimiter). */
    function tokensSlice(body: string): string {
      const start = body.indexOf('## Tokens')
      if (start === -1)
        return ''
      const rest = body.slice(start + '## Tokens'.length)
      const nextH2 = rest.search(/\n## /)
      const endDelim = rest.indexOf('<!-- designspec:reference:end -->')
      const candidates = [nextH2, endDelim].filter(i => i !== -1)
      const end = candidates.length > 0 ? Math.min(...candidates) : rest.length
      return rest.slice(0, end)
    }

    it('test 30 — variant-set Tokens suppresses no-info axes (D8.5-03)', () => {
      // Two-axis Component where `mode` is NO-INFO and `state` carries real
      // information. For each value of state (default / hover), the set of
      // (property, tokenName, nodeName ?? '') triples is IDENTICAL across
      // mode={light, dark} — but DIFFERS across state={default, hover}.
      const stripped = stripForEmit({
        source: {
          fileId: 'f',
          fileName: 'f',
          fileVersion: '1',
          pulledAt: '2026-05-16T00:00:00.000Z',
          designspecVersion: '0.0.0-test',
        },
        tokens: [],
        components: [
          {
            id: 'mixed',
            name: 'Mixed',
            source: { figmaKey: 'k', figmaName: 'Mixed', nodeId: '0:1' },
            props: [],
            slots: [],
            tokensUsed: [],
            variants: {
              axes: [
                { name: 'mode', values: ['light', 'dark'] },
                { name: 'state', values: ['default', 'hover'] },
              ],
              entries: {
                // mode varies trivially: same triples across light/dark.
                // state varies meaningfully: different bg across default/hover.
                'mode=light,state=default': {
                  tokensUsed: [{ property: 'background', tokenName: 'surface.base' }],
                },
                'mode=dark,state=default': {
                  tokensUsed: [{ property: 'background', tokenName: 'surface.base' }],
                },
                'mode=light,state=hover': {
                  tokensUsed: [{ property: 'background', tokenName: 'surface.hover' }],
                },
                'mode=dark,state=hover': {
                  tokensUsed: [{ property: 'background', tokenName: 'surface.hover' }],
                },
              },
            },
            notes: [],
            tree: { kind: 'element', id: '0:1', name: 'Mixed', children: [] },
          },
        ],
      } as any)
      const c = stripped.components[0]!
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      const slice = tokensSlice(r.body)
      // mode is suppressed — note emitted.
      expect(slice).toContain('*Tokens do not vary by `mode`.*')
      // state survives — heading per state value emitted.
      expect(slice).toMatch(/^### state=default$/m)
      expect(slice).toMatch(/^### state=hover$/m)
      // mode heading must NOT appear anywhere.
      expect(slice).not.toMatch(/^### mode=light$/m)
      expect(slice).not.toMatch(/^### mode=dark$/m)
      // Note appears BEFORE the surviving headings.
      const noteIdx = slice.indexOf('*Tokens do not vary by `mode`.*')
      const firstHeadingIdx = slice.indexOf('### state=')
      expect(noteIdx).toBeGreaterThan(-1)
      expect(firstHeadingIdx).toBeGreaterThan(-1)
      expect(noteIdx).toBeLessThan(firstHeadingIdx)
    })

    it('test 31 — all-axes-no-info degenerates to per-axis notes + flat list (D8.5-15 edge case)', () => {
      const stripped = stripForEmit(allAxesNoInfo)
      const c = stripped.components[0]!
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      const slice = tokensSlice(r.body)
      // Both axes suppressed — two notes, in axis-index order (mode then density).
      expect(slice).toContain('*Tokens do not vary by `mode`.*')
      expect(slice).toContain('*Tokens do not vary by `density`.*')
      const modeIdx = slice.indexOf('*Tokens do not vary by `mode`.*')
      const densityIdx = slice.indexOf('*Tokens do not vary by `density`.*')
      expect(modeIdx).toBeLessThan(densityIdx)
      // No `### axis=value` headings whatsoever.
      expect(slice).not.toMatch(/^### \w+=/m)
      // Flat token bullet present (the union-dedup top-level ref).
      expect(slice).toContain('- `background` → `surface.base`')
      // Bullet appears AFTER both notes.
      const bulletIdx = slice.indexOf('- `background` → `surface.base`')
      expect(bulletIdx).toBeGreaterThan(densityIdx)
    })

    it('test 32 — multi-axis-button has zero no-info axes (counter-example)', () => {
      const stripped = stripForEmit(multiAxisButton)
      const c = stripped.components.find(cc => cc.name === 'Button')!
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      const slice = tokensSlice(r.body)
      // No suppression note anywhere — every axis carries information.
      expect(slice).not.toContain('*Tokens do not vary by')
      // Surviving headings preserved.
      expect(slice).toMatch(/^### variant=primary$/m)
      expect(slice).toMatch(/^#### size=l$/m)
      expect(slice).toMatch(/^##### state=hover$/m)
    })

    it('test 33 — no-info-axis notes emit in axis-index order BEFORE surviving headings (Determinism Invariant #5)', () => {
      // Three-axis IR: axes[0]=A and axes[2]=C are no-info; axes[1]=B varies.
      // For each value of B (b1/b2), set of triples is identical across all
      // values of A (a1/a2) and C (c1/c2); but differs between b1 and b2.
      // Build all 8 cells with identical tokens within each B partition.
      const tokensB1 = [{ property: 'background', tokenName: 'surface.base' }]
      const tokensB2 = [{ property: 'background', tokenName: 'surface.alt' }]
      const entries: Record<string, { tokensUsed: typeof tokensB1 }> = {}
      for (const a of ['a1', 'a2']) {
        for (const b of ['b1', 'b2']) {
          for (const c of ['c1', 'c2']) {
            entries[`A=${a},B=${b},C=${c}`] = {
              tokensUsed: b === 'b1' ? tokensB1 : tokensB2,
            }
          }
        }
      }
      const stripped = stripForEmit({
        source: {
          fileId: 'f',
          fileName: 'f',
          fileVersion: '1',
          pulledAt: '2026-05-16T00:00:00.000Z',
          designspecVersion: '0.0.0-test',
        },
        tokens: [],
        components: [
          {
            id: 'three',
            name: 'ThreeAxis',
            source: { figmaKey: 'k', figmaName: 'ThreeAxis', nodeId: '0:1' },
            props: [],
            slots: [],
            tokensUsed: [],
            variants: {
              axes: [
                { name: 'A', values: ['a1', 'a2'] },
                { name: 'B', values: ['b1', 'b2'] },
                { name: 'C', values: ['c1', 'c2'] },
              ],
              entries,
            },
            notes: [],
            tree: { kind: 'element', id: '0:1', name: 'ThreeAxis', children: [] },
          },
        ],
      } as any)
      const c = stripped.components[0]!
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      const slice = tokensSlice(r.body)
      const aIdx = slice.indexOf('*Tokens do not vary by `A`.*')
      const cIdx = slice.indexOf('*Tokens do not vary by `C`.*')
      const headingIdx = slice.indexOf('### B=')
      expect(aIdx).toBeGreaterThan(-1)
      expect(cIdx).toBeGreaterThan(-1)
      expect(headingIdx).toBeGreaterThan(-1)
      // Axis-index order: A (index 0) note before C (index 2) note.
      expect(aIdx).toBeLessThan(cIdx)
      // Both notes BEFORE the first surviving heading.
      expect(cIdx).toBeLessThan(headingIdx)
      // The B-axis heading uses `### B=...` (depth 3 at the top of the hierarchy
      // — surviving axes are NOT promoted to higher heading depth than they
      // would have been; the renderer's convention is `### + axisIdx`. Here B
      // is the only surviving axis; it renders as `### B=...`.).
      expect(slice).toMatch(/^### B=b1$/m)
      expect(slice).toMatch(/^### B=b2$/m)
      // No A or C headings.
      expect(slice).not.toMatch(/^### A=/m)
      expect(slice).not.toMatch(/^### C=/m)
    })
  })

  // quick-260515-lzw — TokenReference.nodeName parenthesized bullet format.
  describe('quick-260515-lzw — `## Tokens` bullet renders nodeName parenthesized', () => {
    // Build a minimal SerializableComponent with only the fields composeBody
    // needs. Shape mirrors `empty` above.
    function makeAtomicComponentWithTokens(
      tokens: Array<{ property: string, tokenName: string, nodeName?: string }>,
    ): typeof button {
      return {
        id: 'b',
        name: 'Bullet',
        source: { figmaKey: 'k', figmaName: 'Bullet', nodeId: '0:1' },
        props: [],
        slots: [],
        tokensUsed: tokens,
        variants: null,
        notes: [],
        // Phase 08.2 / Plan 05 (D-01): tree REQUIRED. Atomic shape per Pitfall 6.
        tree: { kind: 'element' as const, id: '0:1', name: 'Bullet', children: [] },
      } as typeof button
    }

    it('test 23 — atomic-Component bullet renders parenthesized format for descendant binding', () => {
      // Phase 08.5 D8.5-06 / D8.5-15a: atomic path emits a flat bullet list
      // (no more first-segment bucket headings). The bullet line itself MUST
      // carry the parenthesized `(\`shape\`)` between property and arrow.
      const c = makeAtomicComponentWithTokens([
        { property: 'border', tokenName: 'action.secondary.text', nodeName: 'shape' },
      ])
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.body).toContain('- `border` (`shape`) → `action.secondary.text`')
    })

    it('test 24 — root binding still renders 2-part format (regression guard)', () => {
      const c = makeAtomicComponentWithTokens([
        { property: 'border', tokenName: 'action.secondary.border' },
      ])
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      // Exact 2-part bullet present.
      expect(r.body).toContain('- `border` → `action.secondary.border`')
      // Negative assertion: that bullet line has NO `(\`` opening
      // parenthesis-backtick anywhere between the property and the arrow.
      // Anchored regex on the specific line — `(?!` lookahead refuses the
      // parenthesized variant.
      expect(r.body).toMatch(/^- `border` → `action\.secondary\.border`$/m)
      expect(r.body).not.toMatch(/^- `border` \(`[^`]+`\) → `action\.secondary\.border`$/m)
    })

    it('test 25 — variant-set per-cell path (renderAxisLevel) honors the format for both root and descendant bindings', () => {
      // Smoking-gun smoketest case (CONTEXT.md <domain>): a single cell with
      // BOTH a root `border` binding and a descendant `border (shape)` binding
      // — the two would be indistinguishable without nodeName.
      const c = {
        ...makeAtomicComponentWithTokens([]),
        variants: {
          axes: [{ name: 'state', values: ['default'] }],
          entries: {
            'state=default': {
              tokensUsed: [
                { property: 'border', tokenName: 'action.secondary.border' },
                { property: 'border', tokenName: 'action.secondary.text', nodeName: 'shape' },
              ],
            },
          },
        },
      } as typeof button
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      // Both bullets present verbatim.
      expect(r.body).toContain('- `border` → `action.secondary.border`')
      expect(r.body).toContain('- `border` (`shape`) → `action.secondary.text`')
    })

    it('test 26 — WR-04 delimiter scan extends to nodeName', () => {
      // A delimiter inside `nodeName` lands inside the parenthesized region
      // of the rendered bullet — same corruption-on-re-emit risk as
      // property/tokenName. The scan extends to nodeName ?? '' (quick-260515-lzw).
      const c = makeAtomicComponentWithTokens([
        { property: 'background', tokenName: 'ok', nodeName: `bad${DELIMITER_START}` },
      ])
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /token.*reserved delimiter/.test(i.message))).toBe(true)
    })
  })

  // WR-04 — T-5-02 delimiter-scan coverage gap. Verify every body-rendered
  // string field surfaces a warn when it contains the literal delimiter.
  describe('wR-04 — delimiter-in-content extends to slot / variant / prop / token / composition fields', () => {
    function makeComponentWithField<K extends keyof typeof button>(field: K, value: (typeof button)[K]): typeof button {
      return { ...button, [field]: value }
    }

    it('test 14 — slot name containing DELIMITER_START surfaces warn', () => {
      const sneakySlot = { ...button.slots[0]!, name: `sneaky${DELIMITER_START}` }
      const c = makeComponentWithField('slots', [sneakySlot])
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      const w = r.issues.find(i => /slot.*reserved delimiter/.test(i.message))
      expect(w).toBeDefined()
      expect(w?.severity).toBe('warn')
      expect(w?.location?.componentName).toBe(c.name)
    })

    it('test 15 — slot description containing DELIMITER_END surfaces warn', () => {
      const sneakySlot = { ...button.slots[0]!, description: `desc${DELIMITER_END}` }
      const c = makeComponentWithField('slots', [sneakySlot])
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /slot.*reserved delimiter/.test(i.message))).toBe(true)
    })

    it('test 16 — variant axis name containing DELIMITER_START surfaces warn', () => {
      const c = makeComponentWithField('variants', {
        axes: [{ name: `axis${DELIMITER_START}`, values: ['a', 'b'] }],
        entries: {},
      })
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /variant.*reserved delimiter/.test(i.message))).toBe(true)
    })

    it('test 17 — variant axis value containing DELIMITER_END surfaces warn', () => {
      const c = makeComponentWithField('variants', {
        axes: [{ name: 'tone', values: ['safe', `bad${DELIMITER_END}`] }],
        entries: {},
      })
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /variant.*reserved delimiter/.test(i.message))).toBe(true)
    })

    it('test 18 — text prop default containing DELIMITER_START surfaces warn', () => {
      const c = makeComponentWithField('props', [
        { kind: 'text', name: 'label', default: `hi${DELIMITER_START}` },
      ])
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /prop.*reserved delimiter/.test(i.message))).toBe(true)
    })

    it('test 19 — instanceSwap allowedComponent containing DELIMITER_END surfaces warn', () => {
      const c = makeComponentWithField('props', [
        { kind: 'instanceSwap', name: 'icon', allowedComponents: [`Icon${DELIMITER_END}`] },
      ])
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /prop.*reserved delimiter/.test(i.message))).toBe(true)
    })

    // D8.4-08 — instanceSwap `default` (Phase 08.4 Plan 03) is a NEW
    // user-controllable string surface inside the delimited region (rendered
    // in the Props table's default cell). The delimiter scan must walk it
    // alongside the existing `text.default` clause and the
    // `instanceSwap.allowedComponents` clause; otherwise a delimiter inside a
    // resolved default-component name silently corrupts the splice on re-emit.
    it('d8.4-08 — instanceSwap default containing reserved delimiter surfaces warn', () => {
      const c = makeComponentWithField('props', [
        { kind: 'instanceSwap', name: 'icon', default: `Icon${DELIMITER_START}`, allowedComponents: [] },
      ])
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /prop.*reserved delimiter/.test(i.message))).toBe(true)
    })

    it('test 20 — tokensUsed property / tokenName containing DELIMITER_START surfaces warn', () => {
      const c = makeComponentWithField('tokensUsed', [
        { property: 'background', tokenName: `tok${DELIMITER_START}` },
      ])
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /token.*reserved delimiter/.test(i.message))).toBe(true)
    })

    it('test 20b — variants.entries[*].tokensUsed property / tokenName containing DELIMITER_END surfaces warn (quick-260515-h0l)', () => {
      // WR-04 extension: per-cell entries[*].tokensUsed is a NEW
      // token-bearing site introduced by quick-260515-h0l. The delimiter
      // scan must walk it the same way as top-level tokensUsed; otherwise
      // a delimiter inside an entries cell silently corrupts the splice
      // on re-emit (Pitfall 4 of RESEARCH.md).
      const c = makeComponentWithField('variants', {
        axes: [{ name: 'tone', values: ['primary', 'secondary'] }],
        entries: {
          'tone=primary': {
            tokensUsed: [
              { property: 'background', tokenName: `tok${DELIMITER_END}` },
            ],
          },
        },
      })
      const r = composeBody({ component: c, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /token.*reserved delimiter/.test(i.message))).toBe(true)
    })

    // Phase 08.2 / Plan 04 (D-01, D-31, D-32): test 21 (composition-leaf
    // delimiter scan) is REMOVED. `Component.composition: string[]` was
    // removed from the IR; the field is gone from SerializableComponent and
    // the WR-04 composition-leaf delimiter scan was deleted accordingly.
    // The user-controllable string surface for composition entries is now
    // `InstanceNode.componentName`, sanitized at extract time per D-09. The
    // emitter no longer sees user-supplied composition strings, so the scan
    // would always trivially pass. See Plan 04 SUMMARY (Decisions § D-31).

    it('test 22 — clean fixture surfaces no delimiter warns (regression guard)', () => {
      const r = composeBody({ component: button, source: stripped.source, schemaVersion: 1 })
      expect(r.issues.some(i => /reserved delimiter/.test(i.message))).toBe(false)
    })
  })
})
