# Phase 5: MDX emitter - Pattern Map

**Mapped:** 2026-05-08
**Files analyzed:** 22 (13 src + 9 test files + fixture files + package.json)
**Analogs found:** 18 / 22 (4 have no close FS-writing analog in the codebase — see "No Analog Found")

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `packages/mdx/src/frontmatter/serialize.ts` | utility | transform | `packages/figma/src/normalizer/names.ts` | role-match (pure transform) |
| `packages/mdx/src/frontmatter/keyOrder.ts` | utility | transform | `packages/figma/src/normalizer/names.ts` | role-match (pure utility) |
| `packages/mdx/src/frontmatter/stripForEmit.ts` | utility | transform | `packages/core/src/transforms/rename.ts` | role-match (IR structural transform) |
| `packages/mdx/src/body/compose.ts` | utility | transform | `packages/figma/src/normalizer/names.ts` | role-match (pure string assembly) |
| `packages/mdx/src/body/delimiter.ts` | utility | transform | `packages/figma/src/normalizer/names.ts` | role-match (pure string manipulation) |
| `packages/mdx/src/body/tables.ts` | utility | transform | `packages/figma/src/normalizer/names.ts` | role-match (pure string assembly) |
| `packages/mdx/src/writer/kebab.ts` | utility | transform | `packages/figma/src/normalizer/names.ts` | exact (pure name-normalization utility) |
| `packages/mdx/src/writer/write.ts` | service | file-I/O | none — no FS-writer exists yet | no analog |
| `packages/mdx/src/writer/cleanup.ts` | service | file-I/O | none — no FS-cleanup exists yet | no analog |
| `packages/mdx/src/render.ts` | utility | transform | `packages/core/src/transforms/annotate.ts` | role-match (pure IR transform function) |
| `packages/mdx/src/emitter.ts` | service | request-response | `packages/figma/src/source.ts` | role-match (factory returning interface impl) |
| `packages/mdx/src/index.ts` | config | — | `packages/figma/src/index.ts` | exact (split-form barrel) |
| `packages/mdx/package.json` | config | — | `packages/mdx/package.json` (existing) | exact (add dep + script) |
| `packages/mdx/tests/helpers/silentLogger.ts` | utility | — | `packages/figma/tests/helpers/silentLogger.ts` | exact (verbatim copy) |
| `packages/mdx/tests/fixtures/ir/*.ts` | config | — | `packages/core/tests/fixtures/single-button.ts` | exact (TS fixture shape) |
| `packages/mdx/tests/render.test.ts` | test | transform | `packages/figma/tests/normalizer/names.test.ts` | exact (pure unit test pattern) |
| `packages/mdx/tests/writer.test.ts` | test | file-I/O | none — no FS test in codebase | no analog |
| `packages/mdx/tests/cleanup.test.ts` | test | file-I/O | none — no FS test in codebase | no analog |
| `packages/mdx/tests/dryrun.test.ts` | test | file-I/O | none | no analog |
| `packages/mdx/tests/roundtrip.test.ts` | test | file-I/O | none | no analog |
| `packages/mdx/tests/determinism.test.ts` | test | transform | `packages/figma/tests/normalizer/names.test.ts` | role-match |
| `packages/mdx/tests/delimiter-edge-cases.test.ts` | test | transform | `packages/figma/tests/normalizer/names.test.ts` | exact (pure unit test pattern) |
| `packages/mdx/tests/kebab.test.ts` | test | transform | `packages/figma/tests/normalizer/names.test.ts` | exact (pure unit test pattern) |
| `packages/mdx/tests/public-surface.test.ts` | test | — | `packages/figma/tests/public-surface.test.ts` | exact (drift-test pattern) |

---

## Pattern Assignments

### `packages/mdx/src/index.ts` (config — split-form barrel)

**Analog:** `packages/figma/src/index.ts`

**Full file pattern** (lines 1-29):
```typescript
/**
 * Public API of `@designspec/mdx`.
 *
 * Per D5-02 / D2-21 / D4-07: re-exports are FLAT (no namespacing).
 *
 * Per D2-08: every sub-barrel that exports BOTH types and runtime values
 * requires TWO separate re-export lines (`export type { ... }` + `export { ... }`).
 *
 * Convention reminder:
 *   - Type-only re-exports use the `.ts` specifier (erased before NodeNext).
 *   - Runtime re-exports use the `.js` specifier (resolved at runtime under
 *     `module: NodeNext`).
 *
 * Public surface (D5-02):
 *   - mdxEmitter (runtime) + MdxEmitterOptions (type)
 */

// Emitter — runtime
export { mdxEmitter } from './emitter.js'
// Emitter — types
export type { MdxEmitterOptions } from './emitter.ts'
```

**Key rule:** Delete the existing placeholder line (`export const __designspec_mdx_placeholder`). Two symbols total.

---

### `packages/mdx/src/emitter.ts` (service, request-response)

**Analog:** `packages/figma/src/source.ts`

**Interface + factory pattern** (from source.ts lines 17-73):
```typescript
// Interface shape (from source.ts lines 17-28)
export interface FigmaSourceOptions {
  fileId: string
  token?: string
  baseUrl?: string
}

// Factory returning named interface implementation (from source.ts lines 42-73)
export function figmaSource(opts: FigmaSourceOptions): SourceAdapter {
  return {
    name: 'figma',
    async pull(ctx: SourceContext): Promise<Ir> {
      // ... implementation
    },
  }
}
```

**Adapted for emitter.ts** (D5-16 sketch):
```typescript
import type { Emitter, EmitContext, EmitResult, Ir, Issue } from '@designspec/core'
// Runtime imports
import { warn, error, info } from '@designspec/core'

export interface MdxEmitterOptions {
  // empty for v1 — outDir flows via EmitContext.outDir, not factory opts
}

export function mdxEmitter(_opts: MdxEmitterOptions = {}): Emitter {
  return {
    name: 'mdx',
    async emit(ir: Ir, ctx: EmitContext): Promise<EmitResult> {
      const stripped = stripForEmit(ir)
      const written: string[] = []
      const issues: Issue[] = []
      for (const component of [...stripped.components].sort(byName)) {
        // renderComponent + writeFile path, gated by ctx.dryRun
      }
      const removed = await cleanup(stripped, ctx)
      return { written, removed, issues }
    },
  }
}
```

**Issue wrapping pattern** (D5-17 — confirmed from issue.ts lines 42-52):
```typescript
// warn/error/info return Omit<Issue, 'source'>; emitter adds source tag:
const issue: Issue = { ...warn(message, { componentName }), source: 'emitter' }
issues.push(issue)
```

**No `console.*`** — all logging via `ctx.log` (D5-18). See `source.ts:67` where `ctx.log` is passed to the normalizer.

---

### `packages/mdx/src/render.ts` (utility, transform — pure boundary)

**Analog:** `packages/core/src/transforms/annotate.ts`

**Pure function with zero side-effects pattern** (annotate.ts lines 37-91):
```typescript
// Pure function taking IR data, returning transformed data — no ctx.log, no FS
export function annotate(opts: AnnotateOpts): Transform {
  return (ir, ctx) => {
    // ... pure transformation
    return next
  }
}
```

**Adapted for render.ts** — `renderComponent` is even simpler (no `ctx` needed at all):
```typescript
import type { Component, Ir } from '@designspec/core'

// SerializableComponent is a structural TS type (not a class)
export interface SerializableComponent {
  // Component fields with Slot.nodeId removed, arrays pre-sorted
  name: string
  description?: string
  props: Array<Omit<...>>
  slots: Array<Omit<Slot, 'nodeId'>>
  tokensUsed: TokenReference[]
  variants: VariantMatrix | null
  notes: string[]
  source: { figmaKey: string; figmaName: string; nodeId: string }
}

// Pure: zero FS, zero Date.now(), zero env reads
export function renderComponent(
  component: SerializableComponent,
  irSource: SerializableIrSource,
  schemaVersion: number,
): { frontmatter: string; body: string } {
  const frontmatter = serializeFrontmatter(buildFrontmatterValue(component, irSource, schemaVersion))
  const body = composeBody({ description: component.description, reference: buildReference(component) })
  return { frontmatter, body }
}
```

---

### `packages/mdx/src/frontmatter/serialize.ts` (utility, transform)

**Analog:** `packages/figma/src/normalizer/names.ts`

**Pure utility function pattern** (names.ts lines 22-37):
```typescript
// Pure function, named export, JSDoc, zero imports beyond types
export function sanitizeSlotName(rawName: string): string {
  return rawName.replace(/#\d+:\d+$/, '')
}
```

**Adapted for serialize.ts** (D5-05):
```typescript
import { stringify } from 'yaml'
import type { Pair } from 'yaml'
import { keyOrderComparator } from './keyOrder.js'

export function serializeFrontmatter(value: unknown): string {
  return stringify(value, {
    sortMapEntries: keyOrderComparator,
    lineWidth: 0,
    defaultStringType: 'PLAIN',
    defaultKeyType: 'PLAIN',
    directives: false,
    nullStr: 'null',
  })
}
```

**Pitfall (from RESEARCH.md Pitfall 1):** Access Pair key as `String((pair.key as any)?.value ?? pair.key)` — `pair.key` is a YAML Scalar node, not a raw string.

---

### `packages/mdx/src/frontmatter/keyOrder.ts` (utility, transform)

**Analog:** `packages/figma/src/normalizer/names.ts` (pure utility shape)

**Pattern** — export one function, declare lookup table as a const:
```typescript
import type { Pair } from 'yaml'

// Explicit group ranking — lower number = earlier in output
const TOP_LEVEL_ORDER: Record<string, number> = {
  designspec: 0,
  component: 1,
}
const DESIGNSPEC_ORDER: Record<string, number> = {
  schemaVersion: 0,
  source: 1,
}
const COMPONENT_ORDER: Record<string, number> = {
  name: 0,
  variants: 1,
  props: 2,
  slots: 3,
  tokensUsed: 4,
}

export function keyOrderComparator(a: Pair, b: Pair): number {
  const aKey = String((a.key as any)?.value ?? a.key)
  const bKey = String((b.key as any)?.value ?? b.key)
  // ... group ranking logic with alphabetical fallback
  return aKey < bKey ? -1 : aKey > bKey ? 1 : 0
}
```

---

### `packages/mdx/src/frontmatter/stripForEmit.ts` (utility, transform)

**Analog:** `packages/core/src/transforms/rename.ts`

**Structural IR transformation pattern** (rename.ts lines 35-164):
```typescript
// Takes Ir, returns a structurally different typed view (not a class)
export function rename(opts: RenameOpts): Transform {
  return (ir, ctx) => {
    // Build derived data via spread — never mutate ir
    const next = mapComponents(next, (c) => {
      return {
        ...c,
        ...(changed ? { slots: newSlots } : {}),
      }
    })
    return next
  }
}
```

**Adapted for stripForEmit.ts** (D5-11) — simpler (no ctx needed):
```typescript
import type { Ir } from '@designspec/core'

// SerializableIr omits pulledAt, fileName, designspecVersion from source
// SerializableSlot omits nodeId
// Arrays are pre-sorted: props/slots by name, tokensUsed by (property, tokenName)
export interface SerializableIrSource {
  fileId: string
  fileVersion: string
}
export interface SerializableSlot {
  name: string
  description?: string
  preferredComponents: string[]
  hasDefaultContent: boolean
  // nodeId intentionally absent
}
export interface SerializableIr {
  source: SerializableIrSource
  components: SerializableComponent[]
}

export function stripForEmit(ir: Ir): SerializableIr {
  return {
    source: {
      fileId: ir.source.fileId,
      fileVersion: ir.source.fileVersion,
      // pulledAt, fileName, designspecVersion intentionally dropped
    },
    components: ir.components.map((c) => ({
      ...c,
      slots: c.slots
        .map(({ nodeId: _nodeId, ...rest }) => rest)  // strip nodeId
        .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
      props: [...c.props].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
      tokensUsed: [...c.tokensUsed].sort((a, b) => {
        const pc = a.property < b.property ? -1 : a.property > b.property ? 1 : 0
        return pc !== 0 ? pc : a.tokenName < b.tokenName ? -1 : a.tokenName > b.tokenName ? 1 : 0
      }),
      // variants.axes[].values: do NOT sort (Figma order preserved per D5-10)
      // notes: do NOT sort (transform-author-controlled order per D5-10)
    })),
  }
}
```

---

### `packages/mdx/src/body/compose.ts` (utility, transform)

**Analog:** `packages/figma/src/normalizer/names.ts` (pure string function shape)

**Pattern** — pure function, string assembly, no FS:
```typescript
// compose.ts
export interface ComposeBodyInput {
  description?: string
  reference: string       // freshly-rendered reference block (from tables.ts)
  existingFile?: string   // if provided, splice; otherwise emit full template
}

export function composeBody(input: ComposeBodyInput): string {
  // 1. Optional verbatim description (omit entirely if absent)
  // 2. ## Reference section wrapped in delimiters (from delimiter.ts)
  // 3. ## Notes bullets (omit entirely when notes empty)
}
```

---

### `packages/mdx/src/body/delimiter.ts` (utility, transform)

**Analog:** `packages/figma/src/normalizer/names.ts` (pure string function shape)

**Named-constant + pure function pattern** (D5-08):
```typescript
// Two named regex constants — planner picks precise pattern
export const SINGLE_PAIR_PATTERN =
  /<!-- designspec:reference:start -->[\s\S]*?<!-- designspec:reference:end -->/

export const MULTI_PAIR_PATTERN =
  /<!-- designspec:reference:start -->[\s\S]*<!-- designspec:reference:end -->/

export const DELIMITER_START = '<!-- designspec:reference:start -->'
export const DELIMITER_END   = '<!-- designspec:reference:end -->'

// Returns spliced string, or null if edge case prevents safe overwrite
// Issues are returned via the issues array (caller collects them)
export function spliceReference(
  existing: string,
  freshReference: string,
): { result: string | null; issues: Array<Omit<Issue, 'source'>> } {
  // ... edge case logic per D5-08
}
```

---

### `packages/mdx/src/body/tables.ts` (utility, transform)

**Analog:** `packages/figma/src/normalizer/names.ts` (pure utility functions)

**Pattern** — one exported function per table type, all pure string builders:
```typescript
// tables.ts — all functions return string (or empty string when input empty)
export function renderVariantsTable(axes: SerializableComponent['variants']['axes']): string { ... }
export function renderPropsTable(props: SerializableComponent['props']): string { ... }
export function renderSlotsTable(slots: SerializableComponent['slots']): string { ... }
export function renderTokensTable(tokensUsed: SerializableComponent['tokensUsed']): string { ... }
```

---

### `packages/mdx/src/writer/kebab.ts` (utility, transform)

**Analog:** `packages/figma/src/normalizer/names.ts` — exact same pattern (pure name-normalization utility)

**Imports pattern** (names.ts lines 1-16 — no imports beyond the file-level JSDoc):
```typescript
// names.ts has ZERO imports — pure string utilities only
export function sanitizeSlotName(rawName: string): string { ... }
export function normalizeComponentName(figmaName: string): string { ... }
```

**Adapted for kebab.ts** (D5-12):
```typescript
// kebab.ts — zero imports (pure string utility)

/**
 * Convert a PascalCase or camelCase component name to kebab-case filename.
 * D5-12 algorithm:
 *   1. Insert hyphens before uppercase letters following a lowercase (PascalCase splits).
 *   2. Insert hyphens before uppercase letters preceding a lowercase and following an uppercase (acronym handling).
 *   3. Lowercase entire string.
 *   4. Replace non-[a-z0-9-] with '-', collapse repeated hyphens, trim leading/trailing.
 */
export function toKebabCase(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
}
```

---

### `packages/mdx/src/writer/write.ts` (service, file-I/O)

**Analog:** None in codebase — first FS writer. Use Node built-ins pattern.

**Pattern to establish** (from RESEARCH.md Pattern 7 + D5-11/D5-14):
```typescript
import * as fs from 'node:fs/promises'
import * as path from 'node:path'

export async function writeComponent(
  outDir: string,
  kebabName: string,
  frontmatter: string,
  body: string,
  dryRun: boolean,
): Promise<{ path: string; issues: Array<Omit<Issue, 'source'>> }> {
  const filePath = path.join(outDir, `${kebabName}.mdx`)
  // 1. Try to read existing file (undefined if not found)
  // 2. composeBody({ description, reference, existingFile })
  // 3. Assemble: `---\n${frontmatter}---\n\n${body}`
  // 4. if (!dryRun) await fs.writeFile(filePath, content, 'utf8')
  return { path: filePath, issues }
}
```

**Cross-platform rule:** Always `path.join` not template literals with `/`.

---

### `packages/mdx/src/writer/cleanup.ts` (service, file-I/O)

**Analog:** None in codebase — first cleanup/discriminator pattern.

**Pattern to establish** (D5-13):
```typescript
import * as fs from 'node:fs/promises'
import * as path from 'node:path'

export async function cleanup(
  strippedIr: SerializableIr,
  ctx: EmitContext,
): Promise<string[]> {
  const currentNames = new Set(strippedIr.components.map(c => c.name))
  const removed: string[] = []

  let entries: string[]
  try {
    entries = await fs.readdir(ctx.outDir)
  } catch {
    return []  // outDir doesn't exist yet — nothing to clean up
  }

  for (const entry of entries.filter(e => e.endsWith('.mdx'))) {
    const filePath = path.join(ctx.outDir, entry)
    // Read first ~512 bytes, parse frontmatter, check for designspec.schemaVersion
    // If emitter-produced AND component.name not in currentNames:
    //   if (!ctx.dryRun) await fs.unlink(filePath)
    //   removed.push(filePath)
  }
  return removed
}
```

---

## Shared Patterns

### Import specifier conventions (`verbatimModuleSyntax: true`)

**Source:** `packages/figma/src/index.ts` lines 22-29, `packages/core/src/index.ts` lines 32-88
**Apply to:** Every file in `packages/mdx/src/`

```typescript
// Type-only cross-package imports — bare package name
import type { Ir, Component, Emitter, EmitContext, EmitResult, Issue, IssueLocation } from '@designspec/core'

// Runtime cross-package imports — bare package name
import { warn, error, info } from '@designspec/core'

// Internal type-only imports — .ts specifier
import type { SerializableComponent } from './render.ts'

// Internal runtime imports — .js specifier
import { serializeFrontmatter } from './frontmatter/serialize.js'
import { composeBody } from './body/compose.js'
```

### Issue construction and source-tagging

**Source:** `packages/core/src/interfaces/issue.ts` lines 42-52
**Apply to:** `emitter.ts`, `writer/write.ts`, `writer/cleanup.ts`, `writer/kebab.ts` (collision), `body/delimiter.ts`, `body/compose.ts` (description-contains-delimiter edge case)

```typescript
// helpers return Omit<Issue, 'source'>
import { warn, error, info } from '@designspec/core'
import type { Issue } from '@designspec/core'

// emitter stamps source: 'emitter' before pushing to issues[]
const issue: Issue = { ...warn(message, { componentName }), source: 'emitter' }
issues.push(issue)

// Available location fields (issue.ts lines 21-32):
// { componentName?, slotName?, tokenName?, figmaNodeId?, figmaUrl? }
```

### No console.* anywhere

**Source:** `packages/core/src/interfaces/logger.ts` lines 1-23; confirmed in `packages/figma/src/source.ts` which routes all logging through `ctx.log`
**Apply to:** Every file in `packages/mdx/src/`

Pattern: pass `ctx.log` down the call chain; utility functions that are called without a ctx (pure functions) do NOT log — they return issues via the return value.

### Split-form barrel re-export

**Source:** `packages/figma/src/index.ts` lines 21-29
**Apply to:** `packages/mdx/src/index.ts`

```typescript
// Runtime re-exports use the `.js` specifier
export { mdxEmitter } from './emitter.js'
// Type-only re-exports use the `.ts` specifier
export type { MdxEmitterOptions } from './emitter.ts'
```

### Pure unit test structure

**Source:** `packages/figma/tests/normalizer/names.test.ts` lines 1-25
**Apply to:** `tests/kebab.test.ts`, `tests/delimiter-edge-cases.test.ts`, `tests/render.test.ts`

```typescript
import { describe, expect, it } from 'vitest'
import { toKebabCase } from '../../src/writer/kebab.js'  // .js for runtime import

describe('toKebabCase (D5-12)', () => {
  it('converts PascalCase to kebab-case', () => {
    expect(toKebabCase('Button')).toBe('button')
    expect(toKebabCase('PageHeader')).toBe('page-header')
  })
  it('handles acronyms', () => {
    expect(toKebabCase('HTMLParser')).toBe('html-parser')
  })
})
```

### TS IR fixture shape

**Source:** `packages/core/tests/fixtures/single-button.ts` lines 1-89 + `packages/core/tests/fixtures/empty-ir.ts` lines 1-14
**Apply to:** All `packages/mdx/tests/fixtures/ir/*.ts` files

```typescript
// fixture files use `satisfies Ir` to catch shape drift
import type { Ir } from '../../src/ir/types.ts'
// NOTE for mdx fixtures: import from @designspec/core barrel, not deep path
// import type { Ir } from '@designspec/core'  <- use this in mdx package

export const singleButton = {
  source: {
    fileId: 'fixture-single-button',
    fileName: 'Single Button Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',    // present in fixture; stripped by stripForEmit
    designspecVersion: '0.1.0',
  },
  tokens: [...],
  components: [{
    slots: [{ name: 'content', ..., nodeId: '1:3' }],  // nodeId present; stripped by stripForEmit
    notes: ['Use Title Case for button labels.'],
  }],
} satisfies Ir
```

**Key data in `single-button.ts` fixture** (lines 18-89):
- `source.pulledAt`: `'2026-05-07T00:00:00.000Z'` — must be stripped
- `slots[0].nodeId`: `'1:3'` — must be stripped
- `notes`: `['Use Title Case for button labels.']` — must appear in `## Notes` section
- `description`: `'Primary call-to-action button.'` — must appear verbatim in body
- `variants.axes[0].values`: `['primary', 'secondary']` — must NOT be sorted
- `Component.source.nodeId`: `'1:2'` — different from Slot.nodeId; this IS serialized (goes into frontmatter `designspec.source.nodeId`)

### Cross-platform FS test setup

**Source:** RESEARCH.md Pattern 7 (no existing analog — establishes new pattern)
**Apply to:** `tests/writer.test.ts`, `tests/cleanup.test.ts`, `tests/dryrun.test.ts`, `tests/roundtrip.test.ts`

```typescript
import * as os from 'node:os'
import * as path from 'node:path'
import * as fs from 'node:fs'
import { afterEach, beforeEach } from 'vitest'

let tmpDir: string
beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdx-test-'))
})
afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})
```

---

## Fixture Files (tests/fixtures/ir/)

All 7 IR fixtures are **copies** (not imports) from `packages/core/tests/fixtures/`. Cross-package test-internal imports break encapsulation (D2-26).

| Fixture File | Based On | What It Adds/Changes |
|---|---|---|
| `single-button.ts` | `packages/core/tests/fixtures/single-button.ts` | Verbatim copy (already has pulledAt, nodeId, notes) |
| `single-button-with-notes.ts` | `single-button.ts` | Override `notes: ['First note', 'Second note']` |
| `single-button-without-notes.ts` | `single-button.ts` | Override `notes: []` |
| `multi-component.ts` | `single-button.ts` | Add a second component `IconStar` for cleanup tests |
| `slot-with-nodeid.ts` | minimal | One component with `slots: [{ nodeId: 'figma:123', ... }]` |
| `with-pulledat.ts` | `single-button.ts` | Explicit `source.pulledAt: '2026-05-08T12:00:00.000Z'` |
| `empty-ir.ts` | `packages/core/tests/fixtures/empty-ir.ts` | Verbatim copy (`tokens: [], components: []`) |

Import pattern for mdx fixtures (use bare package name):
```typescript
import type { Ir } from '@designspec/core'

export const singleButton = { ... } satisfies Ir
```

---

## Public-Surface Drift Test

### `packages/mdx/tests/public-surface.test.ts`

**Analog:** `packages/figma/tests/public-surface.test.ts` lines 1-61 — mirror exactly

**Full pattern** (figma/tests/public-surface.test.ts):
```typescript
import type { MdxEmitterOptions } from '../src/index.ts'  // type-only
import { describe, expect, it } from 'vitest'
import * as mdx from '../src/index.js'                     // runtime

// Compile-time type assertion
type _AssertTypeExports = [MdxEmitterOptions]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

const expectedRuntimeNames = ['mdxEmitter'] as const

describe('@designspec/mdx — public surface (D5-23)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((mdx as Record<string, unknown>)[name]).toBeDefined()
    })
  }
  it('exports exactly 1 runtime name', () => {
    expect(Object.keys(mdx)).toHaveLength(1)
  })
  it('mdxEmitter is a callable factory', () => {
    expect(typeof mdx.mdxEmitter).toBe('function')
  })
  it('placeholder export from Phase 1 is GONE (D5-03)', () => {
    expect((mdx as Record<string, unknown>).__designspec_mdx_placeholder).toBeUndefined()
  })
})
```

---

## Smoke Test Replacement

### `packages/mdx/tests/smoke.test.ts`

**Analog:** `packages/figma/tests/smoke.test.ts` lines 1-23

**Pattern** (figma smoke.test.ts):
```typescript
import { describe, expect, it } from 'vitest'
import { figmaSource } from '../src/index.js'

describe('@designspec/figma smoke', () => {
  it('figmaSource(opts) returns a SourceAdapter-shaped object with name: "figma"', () => {
    const adapter = figmaSource({ fileId: 'smoke-test', token: 'smoke-test-token' })
    expect(adapter.name).toBe('figma')
    expect(typeof adapter.pull).toBe('function')
  })
})
```

**Adapted for mdx smoke test** (D5-03):
```typescript
import { describe, expect, it } from 'vitest'
import { mdxEmitter } from '../src/index.js'

describe('@designspec/mdx smoke', () => {
  it('mdxEmitter() returns an Emitter-shaped object with name: "mdx"', () => {
    const emitter = mdxEmitter({})
    expect(emitter.name).toBe('mdx')
    expect(typeof emitter.emit).toBe('function')
  })
})
```

---

## Silent Logger Helper

### `packages/mdx/tests/helpers/silentLogger.ts`

**Analog:** `packages/figma/tests/helpers/silentLogger.ts` lines 1-30 — **verbatim copy**

```typescript
/**
 * Capturing Logger for unit-test assertions (per D5-22).
 * Copied from packages/figma/tests/helpers/silentLogger.ts — per-package-copy
 * precedent (D2-26 / D5-22; no shared test-helpers package yet).
 */
import type { Logger } from '@designspec/core'

export interface CapturedLog {
  severity: 'debug' | 'info' | 'warn' | 'error'
  message: string
  meta?: Record<string, unknown>
}

export function silentLogger(): { logger: Logger, captured: CapturedLog[] } {
  const captured: CapturedLog[] = []
  const make = (severity: CapturedLog['severity']) =>
    (message: string, meta?: Record<string, unknown>) => {
      captured.push(meta !== undefined ? { severity, message, meta } : { severity, message })
    }
  return {
    logger: { debug: make('debug'), info: make('info'), warn: make('warn'), error: make('error') },
    captured,
  }
}
```

---

## `package.json` Changes

**File:** `packages/mdx/package.json`
**Analog:** Existing `packages/mdx/package.json` (lines 1-34)

**Two changes only:**

1. Add to `"dependencies"`:
```json
"yaml": "~2.8.0"
```

2. Add to `"scripts"`:
```json
"test": "vitest run"
```

The `build` and `typecheck` scripts stay unchanged. The `tsup.config.ts` and `vitest.config.ts` stay unchanged.

---

## No Analog Found

Files with no close FS-writing or integration-test match in the codebase. Planner should use RESEARCH.md Pattern 7 (cross-platform FS test setup) as the primary reference.

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `packages/mdx/src/writer/write.ts` | service | file-I/O | No FS writer exists in the codebase; first emitter |
| `packages/mdx/src/writer/cleanup.ts` | service | file-I/O | No FS cleanup/discriminator exists; first emitter |
| `packages/mdx/tests/writer.test.ts` | test | file-I/O | No FS integration test in any package; establishes pattern |
| `packages/mdx/tests/cleanup.test.ts` | test | file-I/O | Same — establishes pattern |
| `packages/mdx/tests/dryrun.test.ts` | test | file-I/O | Same |
| `packages/mdx/tests/roundtrip.test.ts` | test | file-I/O | Same |
| `packages/mdx/tests/determinism.test.ts` | test | transform | Closest is `names.test.ts` but no Buffer.equals pattern exists |

For FS tests, use the cross-platform setup pattern documented under "Shared Patterns" above.

---

## Metadata

**Analog search scope:** `packages/figma/src/`, `packages/figma/tests/`, `packages/core/src/`, `packages/core/tests/`, `packages/mdx/`
**Files read:** 22
**Key constraints confirmed:**
- `verbatimModuleSyntax: true` — `.ts` for type imports, `.js` for runtime re-exports
- No `console.*` in `@designspec/mdx` — all logging via `ctx.log`
- `warn`/`error`/`info` return `Omit<Issue, 'source'>` — emitter stamps `source: 'emitter'`
- `Slot.nodeId` invariant confirmed at `packages/core/src/ir/types.ts:108-115`
- `Ir.source.pulledAt` invariant confirmed at `packages/core/src/ir/types.ts:23-28`
- `Component.source.nodeId` is a DIFFERENT field from `Slot.nodeId` and IS serialized into frontmatter
- Split-form barrel pattern confirmed from `packages/figma/src/index.ts`
- silentLogger exact implementation confirmed from `packages/figma/tests/helpers/silentLogger.ts:20-30`
- `single-button.ts` fixture contains `notes`, `description`, `pulledAt`, `Slot.nodeId` — complete for Phase 5 tests

**Pattern extraction date:** 2026-05-08
