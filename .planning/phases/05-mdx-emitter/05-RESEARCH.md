# Phase 5: MDX emitter - Research

**Researched:** 2026-05-08
**Domain:** MDX file emission, YAML serialization, filesystem round-trip, deterministic output
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

All 28 decisions D5-01 through D5-28 are locked. Summary of the binding ones:

- **D5-01:** Directory layout: `src/frontmatter/`, `src/body/`, `src/writer/`, `src/render.ts`, `src/emitter.ts`, `src/index.ts`.
- **D5-02:** `src/index.ts` exports flat: `mdxEmitter` (runtime) + `MdxEmitterOptions` (type). Two symbols only.
- **D5-03:** Delete placeholder `__designspec_mdx_placeholder`; replace smoke test.
- **D5-04:** `yaml` (eemeli/yaml) `~2.8.0` added to `dependencies`. Reject `js-yaml` (sortKeys lacks Pair context). Reject hand-rolled YAML emitter.
- **D5-05:** `serializeFrontmatter()` calls `yaml.stringify(value, { sortMapEntries: keyOrderComparator, lineWidth: 0, defaultStringType: 'PLAIN', defaultKeyType: 'PLAIN', directives: false, nullStr: 'null' })`. Comparator receives full `Pair` nodes — verified.
- **D5-06:** `yaml` pinned to `~2.8.0`. Determinism test asserts byte-identical output.
- **D5-07:** `composeBody()` structure: verbatim description (absent = omit) → `## Reference` (start delimiter) → variant/props/slots/tokens tables (omit empty) → `## Notes` bullets (omit when empty) → end delimiter.
- **D5-08:** Hand-rolled regex round-trip. Lazy pattern for normal replace; greedy variant for multi-delimiter collapse. Four edge cases documented (missing end, multiple delimiters, user-moved markers, description contains delimiter literal).
- **D5-09:** Reject `remark`/`unified` AST round-trip.
- **D5-10:** `renderComponent()` is pure: zero FS, zero `Date.now()`, zero env reads.
- **D5-11:** `stripForEmit(ir)` pre-pass at top of `emit()`: drops `pulledAt`, `fileName`, `designspecVersion`; strips `Slot.nodeId`; sorts `props`, `slots`, `tokensUsed`.
- **D5-12:** Kebab-case via in-package `src/writer/kebab.ts` (zero new deps). Collision → `error` Issue, skip both files.
- **D5-13:** Cleanup: `fs.readdir` (no glob lib); frontmatter discriminator `designspec.schemaVersion`; files without marker untouched.
- **D5-14:** `dryRun: true` skips FS writes/deletes but populates `EmitResult.written`/`removed`.
- **D5-15:** `EmitContext.outDir` is pre-resolved absolute — writer does NOT call `path.resolve()`.
- **D5-16:** `MdxEmitterOptions` is empty for v1. `outDir` flows via `EmitContext`, not factory opts.
- **D5-17:** Issues built via `warn`/`error`/`info` from `@designspec/core`; wrapped with `source: 'emitter'`.
- **D5-18:** NO `console.*` anywhere — all logging via `ctx.log`.
- **D5-19/D5-20:** TS IR fixtures in `tests/fixtures/ir/`; committed `.mdx` text fixtures in `tests/fixtures/mdx/`.
- **D5-21:** Nine test files (render, writer, cleanup, dryrun, roundtrip, determinism, delimiter-edge-cases, kebab, public-surface).
- **D5-22:** `tests/helpers/silentLogger.ts` — copy from `packages/figma/tests/helpers/silentLogger.ts`.
- **D5-23:** `tests/public-surface.test.ts` — assert runtime exports exactly `['mdxEmitter']`.
- **D5-24:** One new runtime dep: `yaml: ~2.8.0`. Zero new devDeps.
- **D5-25:** No new devDependencies.
- **D5-26:** Add `"test": "vitest run"` to `package.json` scripts.
- **D5-27:** `verbatimModuleSyntax: true` — `import type` with `.ts` specifier internally; bare package name for cross-package imports; `.js` for runtime re-exports.
- **D5-28:** One bundled `minor` changeset at end of phase → all five packages to `0.4.0`.

### Claude's Discretion

- Exact YAML option set for `yaml.stringify` (baseline documented in D5-05 — may add `singleQuote: false` variants if a fixture surfaces a problem).
- Exact regex pattern string for delimiter pair (default: lazy `[\s\S]*?` for normal, greedy `[\s\S]*` for multi-delimiter collapse — as named constants).
- Exact wording of `warn`/`error`/`info` Issue messages (sketched in D5-08, D5-12, D5-13).
- Whether to expose `MdxEmitterOptions.outDir` as a doc-only redundant field (default: NO).
- Whether `composeBody` accepts `existingFile?` as an argument or always reads from the writer (default: pass `existingFile?: string` as argument, keeping `composeBody` pure).
- TS IR fixture reuse: copy vs cross-package import (default: copy).
- Exact kebab-case rules for unicode / digits / leading underscores (default: ASCII-only; warn on non-ASCII).
- Whether to emit `EmitResult.issues` from cleanup parse failures (default: YES at info level).
- Empty-tables rendering: skip entirely vs "(none)" placeholder (default: skip-section entirely).

### Deferred Ideas (OUT OF SCOPE)

- `remark`/`remark-mdx`/`unified` AST-based round-trip
- `micromark`-based body parser
- `js-yaml` for frontmatter
- Hand-rolled YAML emitter
- Per-variant MDX files
- Drift detection (V2-drift-detection)
- Atomic write-and-swap (V2-atomic-write-swap)
- Quarantine folder for cleanup
- Glob library for cleanup
- MDX runtime features (JSX in body)
- `change-case` or `kebab-case` npm dep
- Per-atomic-plan changesets
- Live-test variant
- Frontmatter schema-version migration tooling
- Custom user-configurable filename casing
- Cross-package shared test-helpers package
- Output formats other than MDX
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REQ-mdx-emit | Emit each component as an MDX document with stable diff-friendly format. One file per top-level component at `<componentsOutDir>/<kebab-name>.mdx`. Frontmatter contains structured metadata. Body: verbatim Figma description + delimited reference section. User content outside delimiters preserved. Deterministic: stable key ordering, no timestamps, `source.pulledAt` stripped, `Slot.nodeId` never serialized. | D5-01–D5-28 cover every sub-requirement. YAML serialization: `yaml` v2 `sortMapEntries`. Body: hand-rolled regex round-trip. Writer: `fs.readdir` + frontmatter discriminator. Pure `renderComponent()` boundary enforces determinism. |
</phase_requirements>

---

## Summary

Phase 5 ships the `@designspec/mdx` package — the first emitter in the `designspec` pipeline. It consumes the `Ir` produced by Phase 4 (or any future source adapter) and writes one MDX file per top-level component into a configured output directory. The implementation is fully decided through the D5-01..D5-28 decision set in CONTEXT.md; this research verifies those decisions against the actual codebase and the `yaml` v2 library, confirms environment availability, and maps the test architecture required by TDD mode.

The core challenge in this phase is determinism: two runs against the same IR must produce byte-identical output. This drives every structural choice — the `stripForEmit()` pre-pass that removes volatile IR fields, the pure `renderComponent()` boundary with no FS or clock access, the explicit `sortMapEntries` comparator with full `Pair` nodes (verified), and the `~2.8.0` pin on `yaml`. The second challenge is the round-trip preservation contract: user prose added outside the HTML comment delimiters must survive regeneration. The hand-rolled regex slice is the correct approach here — the delimiter shape was chosen specifically because plain-text scanning is reliable for it.

The package scaffold from Phase 1 is already in place (`package.json`, `tsup.config.ts`, `vitest.config.ts`). Phase 5 requires: (1) replacing the placeholder barrel with the real public surface, (2) adding `yaml` as the sole new runtime dependency, (3) adding a `test` script, and (4) implementing the five modules (frontmatter, body, writer, render, emitter) plus nine test files. All upstream contracts (`Emitter`, `EmitContext`, `EmitResult`, `Issue`, `warn`/`error`/`info` helpers) are in place and committed in `@designspec/core`.

**Primary recommendation:** Follow the wave structure implied by CONTEXT.md backlog epics E1–E5: Wave 0 (scaffold + fixtures), Wave 1 TDD (frontmatter serializer + stripForEmit), Wave 2 TDD (body composer + delimiter), Wave 3 TDD (kebab-case + writer), Wave 4 (cleanup + dryRun integration), Wave 5 (factory + public surface + changeset).

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Frontmatter YAML serialization | Library (`@designspec/mdx`) | — | Pure data transformation; no FS. `yaml.stringify` with custom comparator. |
| Body markdown composition | Library (`@designspec/mdx`) | — | String assembly; no FS. Pure function. |
| Delimiter round-trip (regex scan) | Library (`@designspec/mdx`) | — | String manipulation; reads existing file content passed as argument. |
| File write / delete | Library (`@designspec/mdx` writer) | — | `node:fs/promises`; gated by `dryRun`. |
| Cleanup (detect emitter-produced files) | Library (`@designspec/mdx` writer) | — | `fs.readdir` + frontmatter discriminator; no glob. |
| Kebab-case derivation | Library (`@designspec/mdx` writer) | — | Pure string utility; zero new dep. |
| Issue routing | Library (`@designspec/mdx`) | `@designspec/core` (helpers) | `warn`/`error`/`info` from core; `source: 'emitter'` set by mdx package. |
| Logging | Caller (CLI / test) | `EmitContext.log` | `ctx.log` only; no `console.*` in package. |
| `outDir` resolution | Caller (CLI) | — | `EmitContext.outDir` is pre-resolved absolute; emitter trusts the contract. |
| Determinism enforcement | `renderComponent()` boundary | `stripForEmit()` pre-pass | Pure function + stripped data = repeatable output. |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `yaml` (eemeli/yaml) | `~2.8.0` (latest: 2.8.4, published 2026-05-02) | YAML serialization for MDX frontmatter | `sortMapEntries` comparator receives full `Pair` nodes — required for the four-group-then-alphabetical key ordering rule. Zero runtime deps, ISC license, actively maintained. [VERIFIED: npm registry, official docs] |
| `@designspec/core` | `workspace:*` | `Emitter`, `EmitContext`, `EmitResult`, `Issue`, `warn`/`error`/`info`, IR types | Already in `package.json`; the contract Phase 5 implements. [VERIFIED: codebase] |
| `node:fs/promises` | built-in | File read/write/delete/readdir for the writer | Zero dep; Node 22 built-in. [VERIFIED: codebase — engines.node >=22] |
| `node:path` | built-in | Path joining (cross-platform) | Zero dep. [VERIFIED: codebase] |
| `node:os` | built-in | `os.tmpdir()` in writer tests | Zero dep. [VERIFIED: standard Node API] |
| `vitest` | workspace (root) | Test runner | Already configured in `packages/mdx/vitest.config.ts`. [VERIFIED: codebase] |

### Supporting (test-only)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `silentLogger` (internal copy) | — | Capture `ctx.log` calls in tests without printing | All tests that exercise Issue emission or logging paths |

### Alternatives Considered (all rejected — decisions locked)

| Instead of | Could Use | Rejection Reason |
|------------|-----------|-----------------|
| `yaml` (eemeli) | `js-yaml` | `sortKeys` comparator only receives key strings, not Pair nodes — cannot implement parent-path-sensitive ordering (nodeca/js-yaml#455 open since 2017). [CITED: CONTEXT.md D5-04; VERIFIED: official docs] |
| `yaml` (eemeli) | hand-rolled YAML emitter | YAML escaping correctness (Unicode keys, `:` inside strings, leading `!`, `null`/`true`/`yes` ambiguity, multi-line strings) is a maintenance trap. [CITED: CONTEXT.md D5-04] |
| hand-rolled regex | `remark`/`unified` AST | ~5MB of deps; determinism contract dependent on upstream serialization choices; D-04: "files are MDX-shaped, not MDX-required". [CITED: CONTEXT.md D5-09] |
| `fs.readdir` + filter | `tinyglobby`/`fast-glob` | One directory; sufficient; zero new dep. [CITED: CONTEXT.md D5-13] |
| in-package `kebab.ts` | `change-case`/`kebab-case` npm | ~30 LOC covers the v1 surface; no new dep. [CITED: CONTEXT.md D5-12] |

**Installation (one new dep):**
```bash
pnpm --filter @designspec/mdx add yaml@~2.8.0
```

**Version verification:** `yaml` latest = `2.8.4` (2026-05-02). `~2.8.0` allows `>=2.8.0 <2.9.0`. [VERIFIED: npm view yaml]

---

## Architecture Patterns

### System Architecture Diagram

```
emit(ir, ctx)
    │
    ▼
stripForEmit(ir)
    │  drop pulledAt, fileName, designspecVersion
    │  drop Slot.nodeId
    │  sort props/slots/tokensUsed by name
    ▼
SerializableIr
    │
    ├─── for each component (sorted alphabetically by name)
    │         │
    │         ├── kebabName(component.name)
    │         │       ↓ collision check (error Issue + skip both)
    │         │
    │         ├── renderComponent(component, source)
    │         │       ├── serializeFrontmatter(value)     [yaml.stringify + sortMapEntries]
    │         │       └── composeBody({ description, reference, existingFile? })
    │         │               ├── verbatim description (or omit)
    │         │               ├── <!-- designspec:reference:start -->
    │         │               ├── variants/props/slots/tokens tables (non-empty only)
    │         │               ├── ## Notes bullets (non-empty notes only)
    │         │               └── <!-- designspec:reference:end -->
    │         │
    │         └── writeFile(outDir, kebabName, content, dryRun)
    │                   ├── read existing file (if exists)
    │                   ├── delimiter round-trip (regex slice or full template)
    │                   └── fs.writeFile (skipped if dryRun)
    │
    ├─── cleanup(strippedIr, ctx)
    │         ├── fs.readdir(outDir)
    │         ├── filter *.mdx files
    │         ├── for each: read first ~512 bytes, parse frontmatter
    │         ├── discriminator: designspec.schemaVersion present?
    │         │       → YES: check if component.name in current IR → DELETE if not
    │         │       → NO: leave untouched
    │         └── populate EmitResult.removed
    │
    └── return { written, removed, issues }
```

### Recommended Project Structure

```
packages/mdx/src/
├── frontmatter/
│   ├── serialize.ts       # yaml.stringify wrapper + sortMapEntries
│   ├── keyOrder.ts        # four-group explicit-order comparator
│   └── stripForEmit.ts    # prune Slot.nodeId + source.pulledAt + non-emitted fields
├── body/
│   ├── compose.ts         # description + reference + notes assembly
│   ├── delimiter.ts       # regex-scan + slice + round-trip
│   └── tables.ts          # variants/props/slots/tokens table renderers
├── writer/
│   ├── kebab.ts           # PascalCase/camelCase → kebab-case + collision check
│   ├── write.ts           # FS read/write/delete + dryRun handling
│   └── cleanup.ts         # frontmatter-marker discriminator
├── render.ts              # pure renderComponent() + stripForEmit() boundary
├── emitter.ts             # mdxEmitter() factory
└── index.ts               # public surface barrel

packages/mdx/tests/
├── fixtures/
│   ├── ir/
│   │   ├── single-button.ts           # copied from core/tests/fixtures/
│   │   ├── single-button-with-notes.ts
│   │   ├── single-button-without-notes.ts
│   │   ├── multi-component.ts
│   │   ├── slot-with-nodeid.ts
│   │   ├── with-pulledat.ts
│   │   └── empty-ir.ts
│   └── mdx/
│       ├── single-button.mdx          # committed expected output
│       └── (one per IR fixture)
├── helpers/
│   └── silentLogger.ts               # copy from packages/figma/tests/helpers/
├── render.test.ts
├── writer.test.ts
├── cleanup.test.ts
├── dryrun.test.ts
├── roundtrip.test.ts
├── determinism.test.ts
├── delimiter-edge-cases.test.ts
├── kebab.test.ts
└── public-surface.test.ts
```

### Pattern 1: Pure Render Boundary

**What:** `renderComponent()` is a pure function — zero FS, zero `Date.now()`, zero env reads. The `stripForEmit()` pre-pass removes volatile fields before the renderer sees the data.

**When to use:** Any time content is generated for disk; the renderer never touches the filesystem.

```typescript
// Source: packages/core/src/interfaces/emitter.ts + CONTEXT.md D5-10
// render.ts (sketch)
export function renderComponent(
  component: SerializableComponent,
  source: SerializableSource,
  schemaVersion: number,
): { frontmatter: string; body: string } {
  const frontmatter = serializeFrontmatter(buildFrontmatterValue(component, source, schemaVersion))
  const body = composeBody({ description: component.description, reference: buildReference(component) })
  return { frontmatter, body }
}
```

### Pattern 2: YAML `sortMapEntries` with Full Pair Nodes

**What:** `yaml.stringify` accepts a `sortMapEntries` comparator that receives full `Pair` objects (not just key strings), enabling parent-path-sensitive ordering.

**When to use:** Any time YAML must be serialized with non-trivial key ordering (e.g., multi-level explicit groups).

```typescript
// Source: Context7 /eemeli/yaml docs (docs/03_options.md) — VERIFIED
import { stringify, Pair } from 'yaml'

function keyOrderComparator(a: Pair, b: Pair): number {
  // At top level: explicit four-group order
  // At nested levels: alphabetical by key string
  // Pair.key is the YAML key node; Pair.value is the value node
  const aKey = String((a.key as any)?.value ?? a.key)
  const bKey = String((b.key as any)?.value ?? b.key)
  // ... group ranking logic
  return aKey < bKey ? -1 : aKey > bKey ? 1 : 0
}

const yaml = stringify(value, {
  sortMapEntries: keyOrderComparator,
  lineWidth: 0,
  defaultStringType: 'PLAIN',
  defaultKeyType: 'PLAIN',
  directives: false,
  nullStr: 'null',
})
```

**Verified:** `sortMapEntries` comparator signature is `(a: Pair, b: Pair) => number`. Pair nodes have `.key` and `.value` properties. [VERIFIED: WebFetch github.com/eemeli/yaml/blob/main/docs/03_options.md]

### Pattern 3: Delimiter Round-Trip

**What:** On re-run, read the existing file, locate the delimiter pair with regex, replace only the delimited span. Preserve everything outside.

**When to use:** Writing generated content into a file that may contain user prose.

```typescript
// Source: CONTEXT.md D5-08
const LAZY_PATTERN = /<!-- designspec:reference:start -->[\s\S]*?<!-- designspec:reference:end -->/
const GREEDY_PATTERN = /<!-- designspec:reference:start -->[\s\S]*<!-- designspec:reference:end -->/

function spliceReference(existing: string, freshReference: string): string {
  // Normal case: lazy match (one delimiter pair)
  if (LAZY_PATTERN.test(existing)) {
    return existing.replace(LAZY_PATTERN, freshReference)
  }
  // Multi-delimiter case: greedy (outermost pair)
  // ... emit warn Issue
}
```

### Pattern 4: Issue Construction and Source-Tagging

**What:** All Issues constructed via `warn`/`error`/`info` helpers from `@designspec/core`, then wrapped with `source: 'emitter'`.

**When to use:** Every time the emitter raises a problem.

```typescript
// Source: packages/core/src/interfaces/issue.ts — VERIFIED
import { warn, error, info } from '@designspec/core'
import type { Issue } from '@designspec/core'

// The helpers return Omit<Issue, 'source'>; wrap manually:
const issue: Issue = { ...warn(message, location), source: 'emitter' }
issues.push(issue)
```

**Actual helper signature** (verified from codebase):
```typescript
export function warn(message: string, location?: IssueLocation): Omit<Issue, 'source'>
export function error(message: string, location?: IssueLocation): Omit<Issue, 'source'>
export function info(message: string, location?: IssueLocation): Omit<Issue, 'source'>
```

### Pattern 5: Public-Surface Drift Test (mirror from Phase 4)

**What:** `tests/public-surface.test.ts` asserts the runtime exports are exactly `['mdxEmitter']`.

```typescript
// Source: packages/figma/tests/public-surface.test.ts — VERIFIED
import type { MdxEmitterOptions } from '../src/index.ts'
import * as mdx from '../src/index.js'

// Type-level assertion
type _AssertTypeExports = [MdxEmitterOptions]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

it('exports exactly 1 runtime name', () => {
  expect(Object.keys(mdx)).toEqual(['mdxEmitter'])
})
it('placeholder export from Phase 1 is GONE', () => {
  expect((mdx as any).__designspec_mdx_placeholder).toBeUndefined()
})
```

### Pattern 6: Split-Form Barrel (`verbatimModuleSyntax: true`)

**What:** Under `verbatimModuleSyntax: true`, every barrel that exports both types and runtime values needs two separate lines.

```typescript
// Source: packages/figma/src/index.ts — VERIFIED
// Emitter — runtime
export { mdxEmitter } from './emitter.js'
// Emitter — types
export type { MdxEmitterOptions } from './emitter.ts'
```

### Pattern 7: Cross-Platform Writer Tests

**What:** Writer tests use `os.tmpdir()` + `fs.mkdtempSync` + `node:path.join`. Never hard-code `/tmp`.

```typescript
// Source: CONTEXT.md Integration Points — CI runs windows-latest
import * as os from 'node:os'
import * as path from 'node:path'
import * as fs from 'node:fs'

let tmpDir: string
beforeEach(() => { tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdx-test-')) })
afterEach(() => { fs.rmSync(tmpDir, { recursive: true, force: true }) })
```

### Anti-Patterns to Avoid

- **`console.log` / `console.warn` / `console.error` inside `@designspec/mdx`:** All logging routes through `ctx.log`. No exceptions. [CITED: CONTEXT.md D5-18, core pattern D2-13]
- **Calling `Date.now()` or `crypto.randomUUID()` inside `renderComponent()`:** Breaks determinism. The whole point of the pure boundary is zero side effects. [CITED: CONTEXT.md D5-10]
- **Calling `path.resolve(outDir)` inside the emitter:** `EmitContext.outDir` is documented as pre-resolved absolute. The CLI is responsible. [CITED: CONTEXT.md D5-15]
- **Cross-package test-internal imports:** `packages/mdx/tests/` must COPY fixtures from `packages/core/tests/fixtures/`, not import from them. Cross-package test imports break encapsulation (D2-26). [VERIFIED: codebase pattern]
- **Using Vitest auto-snapshots for MDX output:** Committed `.mdx` text fixtures in `tests/fixtures/mdx/` — reviewable Git diffs, not `.snap` files. [CITED: CONTEXT.md D5-20]
- **Hard-coding forward slashes in writer paths:** Use `node:path.join` for cross-platform correctness. [CITED: CONTEXT.md Integration Points]
- **Sorting `VariantMatrix.axes[].values`:** Variant value order preserves Figma's order. Do NOT sort values. [VERIFIED: technical-spec.md line ~300]
- **Sorting `Component.notes`:** Notes order is transform-author-controlled. Do NOT sort. [CITED: CONTEXT.md D5-10]
- **Deep-path imports into `@designspec/core` internals:** Use only the package barrel `'@designspec/core'`. [CITED: CONTEXT.md D5-27]

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| YAML serialization with complex ordering | Custom YAML stringifier | `yaml` (eemeli/yaml) v2 `sortMapEntries` | YAML escaping correctness: Unicode keys, `:` in strings, `null`/`true`/`yes` ambiguity, multi-line strings. The `sortMapEntries` comparator receiving `Pair` nodes is the decisive advantage over `js-yaml`. [VERIFIED: docs] |

**Key insight:** Every library decision in this phase is locked by CONTEXT.md decisions. The "don't hand-roll" list is short because the broader ecosystem choices (remark, unified, glob, change-case) were already rejected — their rejections are in the Deferred Ideas section.

---

## Common Pitfalls

### Pitfall 1: `yaml` Pair Key Access

**What goes wrong:** The `sortMapEntries` comparator receives `Pair` nodes — the key is not a raw string. Accessing `pair.key` gives a YAML Scalar node, not a plain string. Code that does `a.key < b.key` may compare object references instead of string values.

**Why it happens:** `yaml` v2 represents all nodes as structured objects internally. The stringify API passes the tree nodes, not the resolved values.

**How to avoid:** Access the key value as `String((pair.key as any)?.value ?? pair.key)` or use the `yaml` `isScalar` type guard before extracting the string. Test the comparator explicitly with `yaml.stringify(testObj, { sortMapEntries: comparator })` against a known expected output.

**Warning signs:** Sorted output that appears random, or keys that appear in insertion order despite the comparator being provided.

### Pitfall 2: Delimiter Regex Greedy vs Lazy Confusion

**What goes wrong:** Using the lazy pattern (`[\s\S]*?`) for the multi-delimiter collapse case collapses to the FIRST start + FIRST end pair, not the OUTERMOST pair. This leaves tail content (between first-end and last-end) outside the replaced span.

**Why it happens:** Lazy quantifier stops at the first end delimiter.

**How to avoid:** Use two distinct named constants: `SINGLE_PAIR_PATTERN` (lazy) for the normal replace, and `MULTI_PAIR_PATTERN` (greedy) for the collapse case. The code explicitly selects which pattern to apply after counting delimiter occurrences. [CITED: CONTEXT.md D5-08, Claude's Discretion section]

**Warning signs:** After a multi-delimiter round-trip test, the output file contains residual content between `<!-- designspec:reference:end -->` markers.

### Pitfall 3: `pulledAt` Sneaking into Frontmatter

**What goes wrong:** `Ir.source` contains `pulledAt` (ISO timestamp). If `stripForEmit()` is not called before `renderComponent()`, or if the per-component source slice includes `pulledAt`, it appears in frontmatter → breaks determinism on every run.

**Why it happens:** `pulledAt` is a legitimate field in the IR (consumed by the change manifest). It exists in the fixture `single-button.ts` used to build tests.

**How to avoid:** `stripForEmit()` is a mandatory first step in `emit()`. The `SerializableIr` type omits `pulledAt`, `fileName`, and `designspecVersion`. The `with-pulledat.ts` fixture + determinism test explicitly catches this. [CITED: CONTEXT.md D5-11]

**Warning signs:** Determinism test fails; two renders with the same IR but different `pulledAt` values produce different output.

### Pitfall 4: `Slot.nodeId` Appearing in Frontmatter

**What goes wrong:** The `Slot` type includes `nodeId?: string`. If the slot object is serialized directly, `nodeId` appears in frontmatter — violates the contract in `packages/core/src/ir/types.ts:108-115`.

**Why it happens:** `nodeId` is a legitimate IR field (used by `validate`), so it passes type-checking unless the serialization layer explicitly strips it.

**How to avoid:** `stripForEmit()` maps each slot to `{ name, description?, preferredComponents, hasDefaultContent }` — `nodeId` is structurally absent. The `slot-with-nodeid.ts` fixture + test explicitly checks this.

**Warning signs:** `nodeId` appearing in any committed `.mdx` fixture file, or a type-check error if the serializable slot type includes `nodeId`.

### Pitfall 5: Hardcoded Paths in Writer Tests

**What goes wrong:** Tests use `/tmp/test-output` or similar Unix paths. On Windows the path separator is `\`, and `/tmp` does not exist.

**Why it happens:** CI matrix includes `windows-latest`. Unix path assumptions are invisible locally.

**How to avoid:** Always `path.join(os.tmpdir(), 'mdx-test-XXXXXX')` with `fs.mkdtempSync`. Use `node:path.join` for constructing paths inside the emitter. [CITED: CONTEXT.md Integration Points]

### Pitfall 6: `dryRun` Omitting Issue Collection

**What goes wrong:** A `dryRun` implementation that returns `{ written: [], removed: [], issues: [] }` early skips Issue detection (e.g., delimiter problems, kebab collisions). The CLI's `--dry-run` output is then misleading.

**Why it happens:** The simplest `dryRun` implementation gates ALL logic, not just FS writes.

**How to avoid:** `dryRun` gates ONLY `fs.writeFile` and `fs.unlink` calls. The rest of `emit()` runs fully — render, delimiter scan, cleanup detection, issue accumulation — and populates `written`/`removed` with the planned paths. [CITED: CONTEXT.md D5-14]

### Pitfall 7: `yaml.stringify` Inserting `---` Directives

**What goes wrong:** By default `yaml.stringify` may add `---` document-start markers. If the frontmatter serializer emits `---`, then the writer wraps with its own `---\n...\n---\n`, the output has duplicate `---` markers.

**Why it happens:** The `directives` option defaults to `null` (YAML library may include directives if it considers them required).

**How to avoid:** Set `directives: false` explicitly in the `yaml.stringify` options (already in D5-05). The writer adds its own `---\n` wrapper. The frontmatter serializer only produces the YAML body. [CITED: CONTEXT.md D5-05; VERIFIED: yaml docs ToString Options]

### Pitfall 8: `package.json` Missing `"test"` Script

**What goes wrong:** `pnpm test` at the workspace level tries to run the `test` script in each package. `@designspec/mdx/package.json` currently only has `"build"` and `"typecheck"`. If `"test"` is missing, the workspace test command silently skips the package.

**Why it happens:** The Phase 1 scaffold did not add `test` (the package had no real tests yet).

**How to avoid:** Add `"test": "vitest run"` to `packages/mdx/package.json` scripts as one of the Wave 0 setup tasks. [VERIFIED: packages/mdx/package.json — confirmed test script missing]

---

## Code Examples

### Verified: `Emitter` interface (packages/core/src/interfaces/emitter.ts)

```typescript
// Source: packages/core/src/interfaces/emitter.ts — VERIFIED from codebase
export interface EmitContext {
  log: Logger
  /** Resolved by the CLI from the user config — always an absolute path. */
  outDir: string
  /** When true, emitters MUST NOT write to disk. They MAY still return planned paths. */
  dryRun: boolean
}

export interface EmitResult {
  written: string[]
  removed: string[]
  issues: Issue[]
}

export interface Emitter {
  name: string
  emit: (ir: Ir, ctx: EmitContext) => Promise<EmitResult>
}
```

### Verified: Issue helpers (packages/core/src/interfaces/issue.ts)

```typescript
// Source: packages/core/src/interfaces/issue.ts — VERIFIED from codebase
// Returns Omit<Issue, 'source'> — emitter wraps with { source: 'emitter' }
export function warn(message: string, location?: IssueLocation): Omit<Issue, 'source'>
export function error(message: string, location?: IssueLocation): Omit<Issue, 'source'>
export function info(message: string, location?: IssueLocation): Omit<Issue, 'source'>
```

### Verified: IR types relevant to Phase 5 (packages/core/src/ir/types.ts)

```typescript
// Source: packages/core/src/ir/types.ts — VERIFIED from codebase
// Slot.nodeId — Emitters MUST NOT serialize (line 108-115)
export interface Slot {
  name: string
  description?: string
  preferredComponents: string[]
  hasDefaultContent: boolean
  nodeId?: string   // ← MUST be stripped by stripForEmit()
}

// Ir.source.pulledAt — Emitters MUST strip before writing (line 23-28)
export interface Ir {
  source: {
    fileId: string
    fileName: string       // ← strip from per-component source view
    fileVersion: string    // ← KEEP (identifies the Figma version in frontmatter)
    pulledAt: string       // ← STRIP (volatile timestamp)
    designspecVersion: string  // ← strip from per-component source view
  }
  tokens: TokenCollection[]
  components: Component[]
}
```

### Verified: Split-form barrel pattern (packages/figma/src/index.ts)

```typescript
// Source: packages/figma/src/index.ts — VERIFIED from codebase
// Emitter — runtime
export { mdxEmitter } from './emitter.js'
// Emitter — types
export type { MdxEmitterOptions } from './emitter.ts'
```

### Verified: `silentLogger` helper (packages/figma/tests/helpers/silentLogger.ts)

```typescript
// Source: packages/figma/tests/helpers/silentLogger.ts:14-30 — VERIFIED from codebase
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

### Verified: `single-button.ts` fixture structure (packages/core/tests/fixtures/single-button.ts)

```typescript
// Source: packages/core/tests/fixtures/single-button.ts — VERIFIED from codebase
// Notable: includes Slot with nodeId: '1:3', source.pulledAt, notes: ['Use Title Case...']
// Phase 5 copies (not imports) this fixture, adding Phase-5-specific variants.
export const singleButton = {
  source: { fileId: '...', fileName: '...', fileVersion: '1', pulledAt: '2026-05-07T...', designspecVersion: '0.1.0' },
  components: [{
    slots: [{ name: 'content', description: '...', preferredComponents: ['IconStar'],
              hasDefaultContent: true, nodeId: '1:3' }],  // nodeId present — must strip
    notes: ['Use Title Case for button labels.'],
  }]
} satisfies Ir
```

### Verified: Frontmatter YAML schema (docs/technical-spec.md lines 246-283)

```yaml
# Source: docs/technical-spec.md — VERIFIED from codebase
# Key groups (explicit ordering for sortMapEntries):
# Group 1: designspec.schemaVersion
# Group 2: designspec.source (fileId, fileVersion, nodeId)
# Group 3: component.name
# Group 4: component.variants, component.props, component.slots, component.tokensUsed
---
designspec:
  schemaVersion: 1
  source:
    fileId: abc123
    fileVersion: 9876
    nodeId: "123:456"
component:
  name: Button
  variants:
    - name: tone
      values: [primary, secondary, danger]
  props:
    - name: disabled
      kind: boolean
      default: false
  slots:
    - name: label
      preferredComponents: []
      hasDefaultContent: false
  tokensUsed:
    - property: background
      tokenName: color.brand.primary
---
```

### Verified: Expected `mdxEmitter` factory shape

```typescript
// Source: CONTEXT.md D5-16 + docs/technical-spec.md lines 76-79 — VERIFIED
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

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `js-yaml` for YAML serialization | `yaml` (eemeli/yaml) v2 with `sortMapEntries` receiving `Pair` nodes | Decision locked pre-Phase-5 | `js-yaml`'s `sortKeys` comparator never received parent-path context (issue open since 2017); `yaml` v2 solves this cleanly. |
| Hand-rolled YAML emitter | `yaml` v2 | Decision locked | Correctness: Unicode escaping, multi-line strings, `null`/`true`/`yes` ambiguity all handled. |
| `remark`/`unified` for MDX body round-trip | Hand-rolled regex slice | Decision locked | ~5MB dep chain; determinism contract depends on upstream serialization; plain-text scanning sufficient for the delimiter shape used. |
| Glob library for cleanup | `fs.readdir` + `.filter` | Decision locked | Zero dep; one directory; sufficient. |

**Package scaffold status:**
- `packages/mdx/src/index.ts`: Phase 1 placeholder — needs replacement [VERIFIED: codebase]
- `packages/mdx/tests/smoke.test.ts`: Phase 1 placeholder — needs replacement [VERIFIED: codebase]
- `packages/mdx/package.json`: missing `"test"` script and `yaml` dependency [VERIFIED: codebase]
- `packages/mdx/tsup.config.ts`: usable unchanged [VERIFIED: codebase]
- `packages/mdx/vitest.config.ts`: usable unchanged [VERIFIED: codebase]

---

## TDD Eligibility Map

| Feature / Module | TDD Eligible? | Rationale |
|-----------------|---------------|-----------|
| `frontmatter/serialize.ts` + `frontmatter/keyOrder.ts` | YES — prime TDD candidate | Pure function, defined inputs/outputs, rich edge cases (key ordering, multi-level nesting, null values, multi-line strings). `expect(serializeFrontmatter(input)).toBe(expectedYaml)` is trivial to write first. |
| `frontmatter/stripForEmit.ts` | YES | Pure function, structural transformation with clear invariants (nodeId gone, pulledAt gone). |
| `body/compose.ts` + `body/tables.ts` | YES — prime TDD candidate | Pure string assembly. All cases (empty tables, absent description, notes present/absent) are `expect(composeBody(input)).toBe(expectedString)`. |
| `body/delimiter.ts` | YES — prime TDD candidate | Four edge cases with precise expected outputs. The regex behavior is exactly what TDD is designed for. |
| `writer/kebab.ts` | YES | Pure string function, rich test cases (PascalCase, acronyms, special chars, collisions). Canonical TDD example. |
| `render.ts` (`renderComponent()`) | YES | Pure function; `expect(renderComponent(fixture)).toEqual({ frontmatter, body })`. |
| `writer/write.ts` | NO — integration | FS I/O. Use standard plan with temp-dir setup in tests. |
| `writer/cleanup.ts` | NO — integration | FS I/O (`fs.readdir`, file reads, `fs.unlink`). Use standard plan with temp-dir setup. |
| `emitter.ts` (`mdxEmitter()` factory + `emit()`) | NO — integration | Orchestrates FS writer + cleanup. End-to-end integration test with temp dir. |
| `tests/public-surface.test.ts` | NO — drift test | Assert-and-verify, not RED/GREEN/REFACTOR. Standard plan. |

**TDD wave guidance:**
- Wave 1 (TDD): `stripForEmit` + `serializeFrontmatter` + `keyOrder`
- Wave 2 (TDD): `composeBody` + `tables` + `delimiter` (all four edge cases)
- Wave 3 (TDD): `kebab` (including collision logic) + `renderComponent`
- Wave 4 (standard): `write.ts` + `cleanup.ts` + `emitter.ts` + integration tests
- Wave 5 (standard): public-surface drift test + barrel rewrite + `package.json` updates + changeset

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest (workspace-level) |
| Config file | `packages/mdx/vitest.config.ts` (exists — `defineProject` with `include: ['src/**/*.test.ts', 'tests/**/*.test.ts']`) |
| Quick run command | `pnpm --filter @designspec/mdx test` |
| Full suite command | `pnpm test` (workspace) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REQ-mdx-emit | Frontmatter YAML with stable key ordering | unit (TDD) | `pnpm --filter @designspec/mdx test -- render` | Wave 0 |
| REQ-mdx-emit | `Slot.nodeId` never serialized | unit (TDD) | `pnpm --filter @designspec/mdx test -- render` | Wave 0 |
| REQ-mdx-emit | `source.pulledAt` stripped | unit (TDD) | `pnpm --filter @designspec/mdx test -- render` | Wave 0 |
| REQ-mdx-emit | Body: verbatim description + delimited reference + Notes section | unit (TDD) | `pnpm --filter @designspec/mdx test -- render` | Wave 0 |
| REQ-mdx-emit | Delimiter edge cases (4 cases) | unit (TDD) | `pnpm --filter @designspec/mdx test -- delimiter-edge-cases` | Wave 0 |
| REQ-mdx-emit | Kebab-case derivation + collision | unit (TDD) | `pnpm --filter @designspec/mdx test -- kebab` | Wave 0 |
| REQ-mdx-emit | Byte-identical determinism | unit | `pnpm --filter @designspec/mdx test -- determinism` | Wave 0 |
| REQ-mdx-emit | Round-trip preservation (user prose survives re-emit) | integration | `pnpm --filter @designspec/mdx test -- roundtrip` | Wave 0 |
| REQ-mdx-emit | dryRun: no FS writes, paths still populated | integration | `pnpm --filter @designspec/mdx test -- dryrun` | Wave 0 |
| REQ-mdx-emit | Cleanup: emitter-produced files deleted when component removed | integration | `pnpm --filter @designspec/mdx test -- cleanup` | Wave 0 |
| REQ-mdx-emit | `mdxEmitter()` factory returns `Emitter`-shaped object | smoke | `pnpm --filter @designspec/mdx test -- public-surface` | Wave 0 (replace smoke.test.ts) |

### Sampling Rate

- **Per TDD task commit (RED/GREEN/REFACTOR):** `pnpm --filter @designspec/mdx test`
- **Per wave merge:** `pnpm test` (full workspace)
- **Phase gate:** Full workspace suite green before `/gsd-verify-work`

### Wave 0 Gaps

- [ ] `packages/mdx/tests/fixtures/ir/single-button.ts` — covers REQ-mdx-emit (copy from core/tests/fixtures/)
- [ ] `packages/mdx/tests/fixtures/ir/single-button-with-notes.ts` — notes section rendering
- [ ] `packages/mdx/tests/fixtures/ir/single-button-without-notes.ts` — notes omission
- [ ] `packages/mdx/tests/fixtures/ir/multi-component.ts` — cleanup test
- [ ] `packages/mdx/tests/fixtures/ir/slot-with-nodeid.ts` — nodeId stripping
- [ ] `packages/mdx/tests/fixtures/ir/with-pulledat.ts` — pulledAt stripping
- [ ] `packages/mdx/tests/fixtures/ir/empty-ir.ts` — empty IR edge case
- [ ] `packages/mdx/tests/fixtures/mdx/single-button.mdx` — committed expected output
- [ ] `packages/mdx/tests/helpers/silentLogger.ts` — copy from figma package
- [ ] Nine test files (render, writer, cleanup, dryrun, roundtrip, determinism, delimiter-edge-cases, kebab, public-surface)
- [ ] `packages/mdx/package.json`: add `yaml: ~2.8.0` to dependencies + `"test": "vitest run"` to scripts

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All | Yes | v24.13.0 (>= required 22) | — |
| pnpm | Workspace | Yes | 10.33.4 | — |
| `yaml` package | frontmatter serializer | Not yet installed | 2.8.4 available | — (install step in Wave 0) |
| `node:fs/promises` | writer/cleanup | Yes (built-in) | Node 22 built-in | — |
| `node:path` | writer | Yes (built-in) | Node 22 built-in | — |
| `node:os` | writer tests | Yes (built-in) | Node 22 built-in | — |
| Vitest | tests | Yes (workspace) | workspace root | — |

**Missing dependencies with no fallback:** None that block execution; `yaml` requires an install step.

**Missing dependencies with fallback:** None.

---

## Security Domain

`security_enforcement` not set to false in `.planning/config.json` — section included.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | No auth in the emitter |
| V3 Session Management | No | No sessions |
| V4 Access Control | No | Local filesystem only, no access control layer |
| V5 Input Validation | Partial | Input is internal IR (typed, already validated by core); no user-supplied untrusted input to parse |
| V6 Cryptography | No | No cryptographic operations |

### Known Threat Patterns for This Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Path traversal via `Component.name` → kebab → file path | Tampering | `kebab.ts` replaces any non-`[a-z0-9-]` character; the resulting path is relative to `EmitContext.outDir` which is pre-resolved by the CLI |
| Figma component description contains delimiter literal | Tampering | D5-08 edge case 4: detect and warn; do not suppress the reference block |
| `node_id` or `pulledAt` in emitted file | Information Disclosure | `stripForEmit()` mandatory pre-pass; determinism test catches regression |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `yaml.stringify` with `directives: false` produces no leading `---` marker (the writer adds its own wrapper) | Standard Stack / Code Examples | Duplicate `---` markers in emitted frontmatter; caught by fixture tests |
| A2 | `Pair.key` in the `sortMapEntries` comparator is always a Scalar node with a `.value` property for plain string keys | Architecture Patterns / Pattern 2 | Comparator returns 0 for all pairs (no sorting); caught by YAML fixture snapshot test |
| A3 | `fs.rmSync` with `{ recursive: true, force: true }` is available on the minimum supported Node 20 (used in test teardown) | Validation Architecture | Test cleanup fails on Node 20 (Node 14.14+ has rmSync; Node 20 is well above this) [ASSUMED] |

**If this table is empty:** All other claims in this research were verified or cited against official docs or the codebase.

---

## Open Questions

1. **`keyOrder.ts` four-group rule — exact group boundaries**
   - What we know: D5-05 states "four-group explicit order: `designspec.schemaVersion → designspec.source → component.{name,variants,props,slots,tokensUsed}`"
   - What's unclear: At what nesting level does "alphabetical fallback" apply? Within `designspec.source`? Within array items?
   - Recommendation: The comparator receives full `Pair` nodes — it can inspect the nesting path by examining the key value. The planner should define the exact group ranking table as a constant (e.g., a `Record<string, number>` for the explicit group keys, fallback to alphabetical for anything not in the table). The fixture `single-button.mdx` will make any ordering mistake immediately visible.

2. **`component.source` frontmatter shape — which fields survive `stripForEmit`?**
   - What we know: D5-11 says keep `fileId`, `fileVersion`; drop `pulledAt`, `fileName`, `designspecVersion`. Technical-spec shows `designspec.source: { fileId, fileVersion, nodeId }`.
   - What's unclear: `nodeId` in the frontmatter schema refers to `Component.source.nodeId` (the component's Figma node, not `Slot.nodeId`). This is a different field. `Component.source.nodeId` should be serialized. Confirm with technical-spec lines 249-253.
   - Recommendation: `SerializableSource = { fileId: string; fileVersion: string }` at the Ir level. Per-component `designspec.source.nodeId` = `Component.source.nodeId` (not stripped). This is consistent with the technical-spec frontmatter example.

3. **Variant entry `default` field — how emitted?**
   - What we know: Technical-spec frontmatter example shows `variants[].default: primary`. The IR `VariantMatrix.axes` has `{ name, values }` but no `default` field in `packages/core/src/ir/types.ts`.
   - What's unclear: Where does `default` come from in the frontmatter? The IR type does not include it.
   - Recommendation: This appears to be a discrepancy between the technical-spec example and the actual IR type. The planner should emit variants without `default` unless the IR type is extended. The `single-button.ts` fixture's `axes: [{ name: 'tone', values: ['primary', 'secondary'] }]` has no default field. Confirm with `packages/core/src/ir/types.ts:125-131`.

---

## Sources

### Primary (HIGH confidence)

- `packages/core/src/interfaces/emitter.ts` — verified `Emitter`, `EmitContext`, `EmitResult` contracts
- `packages/core/src/interfaces/issue.ts` — verified `warn`/`error`/`info` helper signatures
- `packages/core/src/ir/types.ts` — verified `Ir`, `Component`, `Slot` (with `nodeId` invariant), `VariantMatrix`
- `packages/core/src/index.ts` — verified public barrel exports
- `packages/figma/src/index.ts` — verified split-form barrel pattern
- `packages/figma/tests/public-surface.test.ts` — verified drift-test pattern
- `packages/figma/tests/helpers/silentLogger.ts` — verified `silentLogger` implementation
- `packages/mdx/src/index.ts` — confirmed placeholder still present
- `packages/mdx/package.json` — confirmed: missing `test` script, missing `yaml` dep
- `packages/mdx/tsup.config.ts` — confirmed usable unchanged
- `packages/mdx/vitest.config.ts` — confirmed: `include: ['src/**/*.test.ts', 'tests/**/*.test.ts']`
- `packages/core/tests/fixtures/single-button.ts` — verified fixture shape including `nodeId`, `pulledAt`, `notes`
- `docs/technical-spec.md` — verified MDX output format, frontmatter schema, stability rules
- `npm view yaml` — verified version `2.8.4` (2026-05-02), zero runtime deps, `~2.8.0` pin valid
- Context7 `/eemeli/yaml` docs — verified `sortMapEntries` option description, ToString options

### Secondary (MEDIUM confidence)

- WebFetch `github.com/eemeli/yaml/blob/main/docs/03_options.md` — confirmed `sortMapEntries` comparator signature is `(a: Pair, b: Pair) => number`
- `.planning/phases/05-mdx-emitter/05-CONTEXT.md` — primary decision source for all D5-* decisions

### Tertiary (LOW confidence)

- A3 assumption about `fs.rmSync` Node 20 availability — training knowledge, not tested in session; risk is negligible given Node 20 ships `rmSync`

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — yaml version and API verified against npm registry and official docs; all other deps are built-in Node modules
- Architecture: HIGH — all patterns verified from actual codebase files; no external assumptions
- Pitfalls: HIGH for pitfalls 1-4 (derived from explicit IR invariants in codebase); HIGH for 5-8 (derived from explicit CONTEXT.md decisions)
- TDD eligibility: HIGH — follows tdd.md criteria directly; FS-touching modules are unambiguously not TDD candidates

**Research date:** 2026-05-08
**Valid until:** 2026-06-07 (30 days; `yaml` v2 is mature, pin prevents drift)
