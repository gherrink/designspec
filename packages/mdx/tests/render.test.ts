import { Buffer } from 'node:buffer'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { stripForEmit } from '../src/frontmatter/stripForEmit.js'
import { renderComponent } from '../src/render.js'
import { singleButtonWithoutNotes } from './fixtures/ir/single-button-without-notes.js'
import { singleButton } from './fixtures/ir/single-button.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readFixture = (rel: string) => fs.readFileSync(path.join(__dirname, 'fixtures/mdx', rel), 'utf8')

const stripped = stripForEmit(singleButton)
const buttonComponent = stripped.components.find(c => c.name === 'Button')!
const strippedNoNotes = stripForEmit(singleButtonWithoutNotes)
const noNotesComponent = strippedNoNotes.components[0]!
const emptyComponent = {
  id: 'cmp-empty',
  name: 'Empty',
  source: { figmaKey: 'k', figmaName: 'Empty', nodeId: '0:1' },
  props: [],
  slots: [],
  tokensUsed: [],
  variants: null,
  notes: [],
}

describe('renderComponent (D5-10, D5-11)', () => {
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
  it('test 6 — variants emitted without `default` field', () => {
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1 })
    // The variants section has axes with name/values; v1 IR does not carry a default.
    expect(r.fileContent).toContain('tone')
    expect(r.fileContent).toContain('primary')
    expect(r.fileContent).toContain('secondary')
    // Specifically: under `variants:` there should be no `default:` key.
    // Extract the YAML frontmatter, then isolate just the variants block lines.
    const fmMatch = r.fileContent.match(/^---\n([\s\S]+?)\n---\n/)
    const fm = fmMatch ? fmMatch[1]! : ''
    // Split on `  props:` (the sibling that follows variants) to get only the variants content.
    const variantsStart = fm.indexOf('  variants:')
    const propsStart = fm.indexOf('  props:')
    const variantsEnd = propsStart !== -1 ? propsStart : fm.length
    const variantsBlock = variantsStart !== -1 ? fm.slice(variantsStart, variantsEnd) : ''
    expect(variantsBlock).not.toMatch(/^\s*default:/m)
  })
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
    const r = renderComponent({ component: emptyComponent as any, source: stripped.source, schemaVersion: 1 })
    expect(r.fileContent).toBe(readFixture('empty-component.mdx'))
  })
  it('test 15 — existingFile forwarded; user prose preserved', () => {
    const userFile = `---\nold: yes\n---\n\nUser intro\n<!-- designspec:reference:start -->\nOLD\n<!-- designspec:reference:end -->\nUser outro`
    const r = renderComponent({ component: buttonComponent, source: stripped.source, schemaVersion: 1, existingFile: userFile })
    // The frontmatter is regenerated, but the body's user prose around the delimiters is preserved.
    expect(r.fileContent).toContain('User intro')
    expect(r.fileContent).toContain('User outro')
    expect(r.fileContent).not.toContain('OLD')
  })
})
