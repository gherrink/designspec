import { Buffer } from 'node:buffer'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { stripForEmit } from '../src/frontmatter/stripForEmit.js'
import { renderComponent } from '../src/render.js'
import { avatar } from './fixtures/ir/avatar.js'
import { distributionCard } from './fixtures/ir/distribution-card.js'
import { geometryMultiAxis } from './fixtures/ir/geometry-multi-axis.js'
import { headerMobile } from './fixtures/ir/header-mobile.js'
import { multiAxisButton } from './fixtures/ir/multi-axis-button.js'
import { sectionDarkCtaCard } from './fixtures/ir/section-dark-cta-card.js'
import { singleButtonWithoutNotes } from './fixtures/ir/single-button-without-notes.js'
import { singleButton } from './fixtures/ir/single-button.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readFixture = (rel: string) => fs.readFileSync(path.join(__dirname, 'fixtures/mdx', rel), 'utf8')

const stripped = stripForEmit(singleButton)
const buttonComponent = stripped.components.find(c => c.name === 'Button')!
const strippedNoNotes = stripForEmit(singleButtonWithoutNotes)
const noNotesComponent = strippedNoNotes.components[0]!
const strippedHeaderMobile = stripForEmit(headerMobile)
const headerMobileComponent = strippedHeaderMobile.components.find(c => c.name === 'HeaderMobile')!
const emptyComponent = {
  id: 'cmp-empty',
  name: 'Empty',
  source: { figmaKey: 'k', figmaName: 'Empty', nodeId: '0:1' },
  props: [],
  slots: [],
  tokensUsed: [],
  variants: null,
  notes: [],
  // Phase 08.2 / Plan 05 (D-01): tree REQUIRED on SerializableComponent.
  // Atomic empty-children root per Pitfall 6.
  tree: { kind: 'element' as const, id: '0:1', name: 'Empty', children: [] },
}

/**
 * Utility — isolate the `component:` block of the rendered YAML frontmatter so
 * key-presence assertions don't false-match keys appearing elsewhere in the
 * file (e.g. ## Source body bullets). Pattern from PATTERNS.md.
 */
function isolateComponentBlock(fileContent: string): string {
  const fmMatch = fileContent.match(/^---\n([\s\S]+?)\n---\n/)
  const fm = fmMatch ? fmMatch[1]! : ''
  const start = fm.indexOf('component:')
  return start !== -1 ? fm.slice(start) : ''
}

function isolateFrontmatter(fileContent: string): string {
  const fmMatch = fileContent.match(/^---\n([\s\S]+?)\n---\n/)
  return fmMatch ? fmMatch[1]! : ''
}

describe('renderComponent (D5-10, D5-11, D8-31)', () => {
  it('test 1 — return shape', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(typeof r.fileContent).toBe('string')
    expect(Array.isArray(r.issues)).toBe(true)
    expect(typeof r.refusedOverwrite).toBe('boolean')
  })
  it('test 2 — frontmatter wrapped in ---', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent.startsWith('---\n')).toBe(true)
    expect(r.fileContent.match(/^---\n[\s\S]*?\n---\n/)).not.toBeNull()
  })
  it('test 3 — frontmatter contains designspec + component groups', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toContain('designspec:')
    expect(r.fileContent).toContain('schemaVersion: 1')
    expect(r.fileContent.indexOf('designspec:')).toBeLessThan(r.fileContent.indexOf('component:'))
  })
  it('test 4 — T-5-01: Slot.nodeId stripped; Component.source.nodeId emitted', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).not.toContain('1:3') // Slot.nodeId from singleButton fixture
    expect(r.fileContent).toContain('1:2') // Component.source.nodeId
  })
  it('test 5 — T-5-01: pulledAt absent', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).not.toContain('pulledAt')
  })
  // test 6 (variants `default` per-axis in frontmatter) DELETED — Phase 08.5
  // D8.5-01: variants block no longer emitted in frontmatter. Variant defaults
  // surface via the body `## Variants` table instead (covered by tests 11-14
  // byte-snapshots + the multi-axis describe block below).
  it('test 7 — description verbatim in body', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toContain('Primary call-to-action button.')
  })
  it('test 8 — delimited reference block present', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toContain('<!-- designspec:reference:start -->')
    expect(r.fileContent).toContain('<!-- designspec:reference:end -->')
  })
  it('test 9 — notes inside delimiters', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    const start = r.fileContent.indexOf('<!-- designspec:reference:start -->')
    const end = r.fileContent.indexOf('<!-- designspec:reference:end -->')
    const notesIdx = r.fileContent.indexOf('## Notes')
    expect(notesIdx).toBeGreaterThan(start)
    expect(notesIdx).toBeLessThan(end)
    expect(r.fileContent).toContain('Use Title Case for button labels.')
  })
  it('test 10 — determinism (two calls = byte-identical)', () => {
    const a = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    const b = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(Buffer.from(a.fileContent).equals(Buffer.from(b.fileContent))).toBe(true)
  })
  it('test 11 — snapshot match: single-button', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toBe(readFixture('single-button.mdx'))
  })
  it('test 12 — snapshot match: single-button-without-notes', () => {
    const r = renderComponent({ component: noNotesComponent, source: strippedNoNotes.source, schemaVersion: 1 })
    expect(r.fileContent).toBe(readFixture('single-button-without-notes.mdx'))
    expect(r.fileContent).not.toContain('## Notes')
  })
  it('test 13 — snapshot match: empty component', () => {
    const r = renderComponent({ component: emptyComponent, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toBe(readFixture('empty-component.mdx'))
  })
  it('test 14 — snapshot match: header-mobile (smoketest, D8-35)', () => {
    const r = renderComponent({
      component: headerMobileComponent,
      source: strippedHeaderMobile.source,
      schemaVersion: 1,
    })
    expect(r.fileContent).toBe(readFixture('header-mobile.mdx'))
  })
  it('test 15 — existingFile forwarded; user prose preserved', () => {
    const userFile = `---\nold: yes\n---\n\nUser intro\n<!-- designspec:reference:start -->\nOLD\n<!-- designspec:reference:end -->\nUser outro`
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1, existingFile: userFile })
    expect(r.fileContent).toContain('User intro')
    expect(r.fileContent).toContain('User outro')
    expect(r.fileContent).not.toContain('OLD')
  })

  // Phase 8 — new assertions for the format rewrite (D8-12 / D8-08 / D8-07 / D8-19).

  it('test 16 — ## Schematic heading present in body (D8-12)', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toMatch(/^## Schematic$/m)
    // The fenced xml block exists and starts with the root component tag.
    expect(r.fileContent).toContain('```xml')
    expect(r.fileContent).toMatch(/```xml\n<Button/)
  })
  it('test 17 — no ## Source in body; section order ends at last non-empty (D8.5-11)', () => {
    const r = renderComponent({ component: emptyComponent, source: stripped.source, schemaVersion: 1 })
    // Phase 08.5 D8.5-11: `## Source` block removed entirely; provenance lives
    // in frontmatter (`designspec.generator` + `designspec.source`).
    expect(r.fileContent).not.toMatch(/^## Source$/m)
    // No variant / props / slots / tokens / notes sections — empty component.
    expect(r.fileContent).not.toMatch(/^## Variants$/m)
    expect(r.fileContent).not.toMatch(/^## Props$/m)
    expect(r.fileContent).not.toMatch(/^## Slots$/m)
    expect(r.fileContent).not.toMatch(/^## Tokens$/m)
    expect(r.fileContent).not.toMatch(/^## Notes$/m)
    // ## Schematic always renders (D8-12) — for an empty component it is the
    // single section in the delimited region.
    expect(r.fileContent).toMatch(/^## Schematic$/m)
    const schematicIdx = r.fileContent.indexOf('## Schematic')
    const endIdx = r.fileContent.indexOf('<!-- designspec:reference:end -->')
    expect(schematicIdx).toBeGreaterThan(-1)
    expect(schematicIdx).toBeLessThan(endIdx)
  })
  it('test 18 — omit-empty body: empty slots/props/tokensUsed/notes/source → no body headings (D8-12 / D8.5-11)', () => {
    // single-button-without-notes has empty slots, props, tokensUsed, composition, notes.
    // Wave 2 (D8.5-01): frontmatter no longer carries any of these keys
    // unconditionally — assert componentBlock is just `name`. Wave 3 (D8.5-11)
    // also drops the body `## Source` block — assert its absence too.
    const r = renderComponent({ component: noNotesComponent, source: strippedNoNotes.source, schemaVersion: 1 })
    const componentBlock = isolateComponentBlock(r.fileContent)
    expect(componentBlock).not.toMatch(/^\s*slots:/m)
    expect(componentBlock).not.toMatch(/^\s*props:/m)
    expect(componentBlock).not.toMatch(/^\s*tokensUsed:/m)
    expect(componentBlock).not.toMatch(/^\s*composition:/m)
    expect(componentBlock).not.toMatch(/^\s*variants:/m)
    expect(r.fileContent).not.toMatch(/^## Slots$/m)
    expect(r.fileContent).not.toMatch(/^## Props$/m)
    expect(r.fileContent).not.toMatch(/^## Tokens$/m)
    expect(r.fileContent).not.toMatch(/^## Notes$/m)
    expect(r.fileContent).not.toMatch(/^## Source$/m)
  })
  it('test 19 — lean frontmatter (D8.5-01): only designspec.{schemaVersion, generator, source} + component.name', () => {
    // Phase 08.5 D8.5-01: variants / props / slots / tokensUsed / composition
    // are DROPPED unconditionally from the frontmatter — downstream structured-
    // data consumers read the IR JSON sidecar instead. The Component block
    // carries `name` only. The designspec block now carries `generator`
    // (verbatim passthrough of source.designspecVersion per D8.5-09 / D8.5-10).
    const r = renderComponent({ component: emptyComponent, source: stripped.source, schemaVersion: 1 })
    const fm = isolateFrontmatter(r.fileContent)
    // Legacy component-level keys absent from frontmatter (D8.5-01).
    expect(fm).not.toMatch(/^\s*variants:/m)
    expect(fm).not.toMatch(/^\s*props:/m)
    expect(fm).not.toMatch(/^\s*slots:/m)
    expect(fm).not.toMatch(/^\s*tokensUsed:/m)
    expect(fm).not.toMatch(/^\s*composition:/m)
    // designspec block carries exactly schemaVersion, generator, source.
    expect(fm).toMatch(/schemaVersion: 1/)
    expect(fm).toMatch(/generator: designspec@/)
    expect(fm).toMatch(/source:/)
    // Component block: name only.
    const componentBlock = isolateComponentBlock(r.fileContent)
    expect(componentBlock).toMatch(/^component:\n\s+name: Empty/)
  })
  it('test 20 — designspec.generator in frontmatter (D8.5-09 / D8.5-10); Generated-by body line removed (D8.5-11)', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    const fm = isolateFrontmatter(r.fileContent)
    // designspecVersion key itself must NOT appear in YAML — surfaced via
    // `generator: designspec@<version>` instead (D8.5-09 / D8.5-10 verbatim
    // passthrough, no SemVer normalization).
    expect(fm).not.toMatch(/designspecVersion/)
    // generator key in designspec block; value is verbatim source.designspecVersion.
    expect(fm).toMatch(/generator: designspec@0\.1\.0/)
    // Wave 3 (D8.5-11) dropped the body `## Source` block; the legacy
    // `Generated by …` bullet is gone — provenance is solely in frontmatter.
    expect(r.fileContent).not.toMatch(/Generated by `designspec`/)
    expect(r.fileContent).not.toMatch(/^## Source$/m)
  })
  // test 21 (composition emitted in YAML) DELETED — Phase 08.5 D8.5-01:
  // composition no longer emitted in frontmatter. Composition information
  // surfaces via the body Schematic block (InstanceNode children render as
  // `<IconArrow />`, `<IconStar />` etc.) and via the IR JSON sidecar.
  it('test 22a — body starts with `# {Component.name}` H1 heading (CR-01 / ADR-0008 lines 99-104)', () => {
    // First emit, no existing file — every fresh render must lead with the H1.
    for (const [component, source] of [
      [buttonComponent, stripped.source],
      [noNotesComponent, strippedNoNotes.source],
      [emptyComponent, stripped.source],
      [headerMobileComponent, strippedHeaderMobile.source],
    ] as const) {
      const r = renderComponent({ component, source, schemaVersion: 1 })
      // Skip past the closing `---\n` of the frontmatter to the body's first line.
      const bodyStart = r.fileContent.indexOf('\n---\n') + '\n---\n'.length
      const body = r.fileContent.slice(bodyStart).replace(/^\n+/, '')
      expect(body.startsWith(`# ${component.name}\n`)).toBe(true)
    }
  })
  it('test 22b — description with trailing whitespace produces exactly one blank line before delimiter (WR-02)', () => {
    // Synthesise a component whose description ends with `\n` — the renderer
    // must trim trailing whitespace and emit exactly one blank line before
    // the delimiter (no 3+ blank-line drift, byte-identical determinism).
    const tweakedButton = { ...buttonComponent, description: 'Primary call-to-action button.\n\n' }
    const r = renderComponent({ component: tweakedButton, source: stripped.source, schemaVersion: 1 })
    // Description followed by exactly one blank line, then the delimiter — no triple newlines.
    expect(r.fileContent).toContain('Primary call-to-action button.\n\n<!-- designspec:reference:start -->')
    expect(r.fileContent).not.toContain('Primary call-to-action button.\n\n\n')
  })
  it('test 22 — HeaderMobile scope contract: no descendant leak (D8-24 / T-08-06-02)', () => {
    const r = renderComponent({
      component: headerMobileComponent,
      source: strippedHeaderMobile.source,
      schemaVersion: 1,
    })
    // Composition leaves are referenced by NAME only (D8-24 — no attributes,
    // no inline slots / props). Assert both name references present.
    expect(r.fileContent).toContain('<Logo />')
    expect(r.fileContent).toContain('<IconButton />')
    // Scope contract: no descendant-leak. The Logo and IconButton in this
    // fixture have ZERO props / slots / tokens / variants — assert NONE of
    // those keys appear inside the HeaderMobile spec. (Their own specs would
    // live in logo.mdx / icon-button.mdx; we don't render those here.)
    // The HeaderMobile rendering must not include Logo's / IconButton's own
    // internals: we assert there is no `<Logo` followed by attributes (every
    // composition-leaf reference is `<Logo />` exactly), and no `<IconButton`
    // attribute-bearing form.
    expect(r.fileContent).not.toMatch(/<Logo [^/]/)
    expect(r.fileContent).not.toMatch(/<IconButton [^/]/)
  })
})

/**
 * 260515-cfa Task 4: multi-axis MDX render regression. The Phase 8 MDX
 * emitter already loops `Component.variants.axes` end-to-end (schematic,
 * tables, frontmatter) per RESEARCH.md §4 — this fixture is the canonical
 * proof that no flatten-to-notes happens at the emitter layer.
 */
describe('multi-axis component render (260515-cfa Task 4)', () => {
  const strippedMulti = stripForEmit(multiAxisButton)
  const multiButtonComponent = strippedMulti.components.find(c => c.name === 'Button')!

  it('schematic — multi-axis Button atomic root renders as `<Button />` per ADR-0010 walker (D-22..D-30; D8-22 superseded)', () => {
    const r = renderComponent({
      component: multiButtonComponent,
      source: strippedMulti.source,
      schemaVersion: 1,
    })
    // Phase 08.2 / ADR-0010 supersedes ADR-0008 D8-21..D8-22: variant axes are
    // NOT schematic root-tag attributes anymore. The walker (D-22..D-30) only
    // emits layout + tokens from `Component.tree`; variant axes live in the
    // ## Variants TABLE only (preserved by the next test). For the atomic
    // Button fixture (tree empty-children root, no tokens, no layout style),
    // the schematic renders as a single self-closing tag with no attrs.
    expect(r.fileContent).toContain('```xml\n<Button />\n```')
    // Variant axis names are still surfaced via the ## Variants table —
    // this test's regression value moves there (covered by the next it()
    // block and by the frontmatter `variants:` block test below).
  })

  it('variants table renders one row per axis with per-axis defaults (D8-13)', () => {
    const r = renderComponent({
      component: multiButtonComponent,
      source: strippedMulti.source,
      schemaVersion: 1,
    })
    // D8-13: `| axis | values | default |` header + one row per axis.
    expect(r.fileContent).toMatch(/^## Variants$/m)
    expect(r.fileContent).toContain('| axis | values | default |')
    // Variant row — values comma-joined, default `primary`.
    expect(r.fileContent).toMatch(/\| variant \| primary, secondary, tertiary, gradient \| primary \|/)
    // Size row — default `m`.
    expect(r.fileContent).toMatch(/\| size \| s, m, l \| m \|/)
    // State row — default `default`.
    expect(r.fileContent).toMatch(/\| state \| default, hover, focus \| default \|/)
  })

  // frontmatter `variants:` block test DELETED — Phase 08.5 D8.5-01: variants
  // no longer emitted in frontmatter. The body `## Variants` table still
  // surfaces all three axes with per-axis defaults (covered by the test
  // immediately above + the `multi-axis-button` byte-snapshot path).

  it('rendered output does not contain the legacy multi-axis flatten note anywhere', () => {
    const r = renderComponent({
      component: multiButtonComponent,
      source: strippedMulti.source,
      schemaVersion: 1,
    })
    // The pre-fix figma normalizer pushed a synthesized "Multi-axis variant
    // set ... v1 single-axis" note onto the merged Component. The MDX
    // emitter would have rendered that under `## Notes`. Multi-axis is now
    // silent on success — no such note exists in the IR, so the MDX
    // rendering MUST NOT contain the legacy substring.
    expect(/multi-axis variant set/i.test(r.fileContent)).toBe(false)
    expect(/v1 single-axis/i.test(r.fileContent)).toBe(false)
  })

  /**
   * quick-260515-h0l: per-cell `## Tokens` rendering — variant-set Components
   * now emit nested headings (`### variant=...` / `#### size=...` /
   * `##### state=...`) with per-cell ASCII-sorted bullet lists instead of
   * the legacy flat first-segment buckets (since Phase 08.5 D8.5-06 / D8.5-15a
   * the atomic path also dropped the buckets in favour of a flat list).
   * Cells absent from entries OR whose entries[cellKey].tokensUsed is empty
   * are SKIPPED — no empty leaf headings.
   */
  describe('per-cell ## Tokens rendering (quick-260515-h0l Task 2)', () => {
    /** Slice the `## Tokens` section out of the rendered file (Tokens → Notes / end-delimiter; D8.5-11 removed ## Source). */
    function tokensSlice(fileContent: string): string {
      const start = fileContent.indexOf('## Tokens')
      if (start === -1)
        return ''
      // Tokens is followed by either `## Notes` (post-Wave-3 last section) or
      // the end delimiter when Notes is absent. `## Source` is no longer
      // emitted (D8.5-11).
      const notesIdx = fileContent.indexOf('## Notes', start)
      const endIdx = fileContent.indexOf('<!-- designspec:reference:end -->', start)
      const end = notesIdx !== -1 ? notesIdx : endIdx
      return end !== -1 ? fileContent.slice(start, end) : fileContent.slice(start)
    }

    it('test 1 — nested ## Tokens layout: ### variant= / #### size= / ##### state= with per-cell bullet (D8-18 / quick-260515-h0l)', () => {
      const r = renderComponent({
        component: multiButtonComponent,
        source: strippedMulti.source,
        schemaVersion: 1,
      })
      // ## Tokens H2 wrapper preserved.
      expect(r.fileContent).toMatch(/^## Tokens$/m)
      // Nested headings — outermost ### variant=, inner #### size=, leaf ##### state=.
      expect(r.fileContent).toMatch(/^### variant=primary$/m)
      expect(r.fileContent).toMatch(/^#### size=l$/m)
      expect(r.fileContent).toMatch(/^##### state=hover$/m)
      expect(r.fileContent).toMatch(/^##### state=default$/m)
      // Per-cell bullet under the primary/l/hover leaf.
      expect(r.fileContent).toContain('- `background` → `action.primary.background-hover`')
      // Multi-token cell (primary/l/default): both bullets present, ASCII-sorted by property.
      const slice = tokensSlice(r.fileContent)
      const bgIdx = slice.indexOf('- `background` → `action.primary.background`')
      const textIdx = slice.indexOf('- `text` → `action.primary.text`')
      expect(bgIdx).toBeGreaterThan(-1)
      expect(textIdx).toBeGreaterThan(-1)
      expect(bgIdx).toBeLessThan(textIdx) // background < text ASCII-sorted.
    })

    it('test 2 — no `**Color**` / `**Spacing**` / `**Other**` bucket headings inside the multi-axis ## Tokens section', () => {
      const r = renderComponent({
        component: multiButtonComponent,
        source: strippedMulti.source,
        schemaVersion: 1,
      })
      const slice = tokensSlice(r.fileContent)
      // First-segment bucket headings MUST NOT appear at variant-set leaves —
      // each cell partitions semantically; an extra heading layer is overkill.
      // (Phase 08.5 D8.5-06 / D8.5-15a: the atomic path also dropped the
      // buckets and renders a flat list.)
      expect(slice).not.toMatch(/^\*\*Color\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Spacing\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Typography\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Border\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Effect\*\*$/m)
      expect(slice).not.toMatch(/^\*\*Other\*\*$/m)
    })

    it('test 3 — cell-iteration order: variants[axes[i].values] cartesian walk (### variant=primary precedes ### variant=secondary)', () => {
      const r = renderComponent({
        component: multiButtonComponent,
        source: strippedMulti.source,
        schemaVersion: 1,
      })
      // Walk axes[0].values in declared order: primary then secondary then
      // tertiary then gradient. The fixture has 2 cells under primary and 1
      // under secondary; both must surface in axis order, not entries-insert
      // order or alphabetical order.
      const primaryIdx = r.fileContent.indexOf('### variant=primary')
      const secondaryIdx = r.fileContent.indexOf('### variant=secondary')
      expect(primaryIdx).toBeGreaterThan(-1)
      expect(secondaryIdx).toBeGreaterThan(-1)
      expect(primaryIdx).toBeLessThan(secondaryIdx)
    })

    it('test 4 — absent cells skipped: state=focus has NO entry → no `##### state=focus` heading anywhere', () => {
      const r = renderComponent({
        component: multiButtonComponent,
        source: strippedMulti.source,
        schemaVersion: 1,
      })
      // The fixture populates only 3 cells; state=focus is never present.
      expect(r.fileContent).not.toMatch(/^##### state=focus$/m)
      // Whole subtrees with no populated leaves are also skipped — tertiary
      // and gradient variants have no entries.
      expect(r.fileContent).not.toMatch(/^### variant=tertiary$/m)
      expect(r.fileContent).not.toMatch(/^### variant=gradient$/m)
    })

    it('test 5 — atomic single-button.mdx snapshot byte-identical: atomic Components render a flat token bullet list (Phase 08.5 D8.5-06 / D8.5-15a)', () => {
      // The pre-existing `single-button.mdx` snapshot exercises the ATOMIC
      // path (variants populated with `tone` axis BUT entries is empty
      // EXCEPT for a sparse override on description). Phase 08.5 D8.5-06 /
      // D8.5-15a regenerated the fixture: Tokens now render as a flat bullet
      // list ordered by stripForEmit's three-tuple pre-sort
      // (property, tokenName, nodeName ?? '').
      const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
      expect(r.fileContent).toBe(readFixture('single-button.mdx'))
      // Belt-and-braces: atomic output NO LONGER contains the `**Color**`
      // bucket heading (the legacy first-segment partition is gone).
      expect(r.fileContent).not.toMatch(/^\*\*Color\*\*$/m)
      // The single token bullet still renders verbatim via formatTokenBullet.
      expect(r.fileContent).toContain('- `background` → `color.brand.primary`')
    })

    it('test 7 — renderNonDefaultCombinations filters tokensUsed-only entries: no `### Non-default combinations` for multi-axis Button', () => {
      const r = renderComponent({
        component: multiButtonComponent,
        source: strippedMulti.source,
        schemaVersion: 1,
      })
      // Fixture's entries carry ONLY `tokensUsed` as their override field.
      // The sparse-overrides subsection must skip them (otherwise every cell
      // surfaces twice: under ## Tokens AND under ### Non-default
      // combinations — Pitfall 6 of RESEARCH.md).
      expect(r.fileContent).not.toMatch(/^### Non-default combinations$/m)
    })

    it('test 8 — CR-03 regression: renderNonDefaultCombinations filters `tree`-only entries (BRANCH-A interaction)', () => {
      // The `geometry-multi-axis` fixture's entries carry ONLY `tree` (the
      // Phase 08.6 BRANCH-A per-variant-tree write). They surface via
      // `## Geometry` (and the inline schematic), so the sparse-overrides
      // subsection must skip them too — otherwise every variant cell with a
      // geometry delta would emit a spurious `- 'cellKey' — sparse override
      // on tree` bullet (CR-03 of REVIEW.md). Equivalent semantics to test 7
      // but covering the second member of TRIVIAL_OVERRIDE_FIELDS.
      const strippedGeom = stripForEmit(geometryMultiAxis)
      const c = strippedGeom.components[0]!
      const r = renderComponent({
        component: c,
        source: strippedGeom.source,
        schemaVersion: 1,
      })
      expect(r.fileContent).not.toMatch(/^### Non-default combinations$/m)
      expect(r.fileContent).not.toMatch(/sparse override on tree/)
      // Combined-trivial guard: even `tokensUsed, tree` entries are filtered.
      expect(r.fileContent).not.toMatch(/sparse override on tokensUsed, tree/)
    })
  })
})

/**
 * Phase 08.2 / Plan 05 Task 5.3 — ADR-0010 D10-09 calibration-set goldens.
 *
 * The two worked-example pairs (section-dark-cta-card, distribution-card)
 * + the atomic D-38 Avatar pair are the smoketest reverify target (Plan 07
 * D-41) and the canonical docs example source (Plan 08). Round-tripping
 * the fixture pair guards against drift in the walker output.
 */
describe('aDR-0010 D10-09 calibration goldens (Plan 05 Task 5.3 / D-37 / D-38)', () => {
  it('avatar — atomic D-38 fixture round-trips byte-identically', () => {
    const stripped = stripForEmit(avatar)
    const c = stripped.components[0]!
    const r = renderComponent({ component: c, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toBe(readFixture('avatar.mdx'))
  })
  it('section-dark-cta-card — D-37 worked example round-trips byte-identically', () => {
    const stripped = stripForEmit(sectionDarkCtaCard)
    const c = stripped.components[0]!
    const r = renderComponent({ component: c, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toBe(readFixture('section-dark-cta-card.mdx'))
  })
  it('distribution-card — D-37 worked example round-trips byte-identically', () => {
    const stripped = stripForEmit(distributionCard)
    const c = stripped.components[0]!
    const r = renderComponent({ component: c, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toBe(readFixture('distribution-card.mdx'))
  })
  // section-dark-cta-card "composition derives [Button]" and distribution-card
  // "composition omitted when empty" tests DELETED — Phase 08.5 D8.5-01:
  // composition no longer emitted in frontmatter at all. The body Schematic
  // block still references `<Button />` (covered by the byte-snapshot above).
  it('avatar — atomic root renders as <Avatar /> via the walker (D-30 / Pitfall 6)', () => {
    const stripped = stripForEmit(avatar)
    const c = stripped.components[0]!
    const r = renderComponent({ component: c, source: stripped.source, schemaVersion: 1 })
    // The Avatar tree is `{ kind: 'element', children: [] }` → walker emits
    // `<Avatar />`. Variant axes (size) live in the ## Variants table only
    // per the ADR-0010 supersession of D8-21..D8-22.
    expect(r.fileContent).toContain('```xml\n<Avatar />\n```')
    // ## Variants table still surfaces the size axis.
    expect(r.fileContent).toMatch(/\| size \| sm, md, lg \|/)
  })

  // -------------------------------------------------------------------------
  // Phase 08.4 D8.4-08 frontmatter-props tests DELETED — Phase 08.5 D8.5-01:
  // `props:` block no longer emitted in frontmatter. The instanceSwap
  // `default` field still flows through the IR and surfaces in the body
  // `## Props` table (covered by `tests/body/tables.test.ts` + the
  // `section-dark-cta-card.mdx` byte-snapshot, which exercises the
  // instanceSwap-with-default render path in the Schematic block).
  // -------------------------------------------------------------------------
})
