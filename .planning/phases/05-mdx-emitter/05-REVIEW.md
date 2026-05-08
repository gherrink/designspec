---
phase: 05-mdx-emitter
reviewed: 2026-05-08T14:00:00Z
depth: standard
files_reviewed: 12
files_reviewed_list:
  - packages/mdx/src/index.ts
  - packages/mdx/src/emitter.ts
  - packages/mdx/src/render.ts
  - packages/mdx/src/body/compose.ts
  - packages/mdx/src/body/delimiter.ts
  - packages/mdx/src/body/tables.ts
  - packages/mdx/src/frontmatter/keyOrder.ts
  - packages/mdx/src/frontmatter/serialize.ts
  - packages/mdx/src/frontmatter/stripForEmit.ts
  - packages/mdx/src/writer/kebab.ts
  - packages/mdx/src/writer/write.ts
  - packages/mdx/src/writer/cleanup.ts
findings:
  critical: 3
  warning: 3
  info: 3
  total: 9
status: clean
rereview:
  iteration: 2
  reviewed: 2026-05-08T12:27:00Z
  files_verified: 5
  new_findings:
    critical: 0
    warning: 0
    info: 1
    total: 1
  status: clean
---

# Phase 5: Code Review Report

**Reviewed:** 2026-05-08T14:00:00Z
**Depth:** standard
**Files Reviewed:** 12
**Status:** issues_found

## Summary

Phase 5 ships the `@designspec/mdx` package: frontmatter serializer, body composer with
delimiter round-trip, kebab-case writer, cleanup, and the `mdxEmitter()` factory. The overall
architecture is sound — the `stripForEmit()` pre-pass, pure `renderComponent()` boundary,
hand-rolled regex splice, and frontmatter-marker discriminator all implement the D5-01..D5-28
decisions correctly. The kebab path-traversal hardening (T-5-03) and Slot.nodeId / pulledAt
stripping (T-5-01) are correctly implemented and tested.

Three blocking defects were found:

1. `cleanup.ts` `extractComponentName` regex captures YAML-quoted strings verbatim (including the
   surrounding `"` or `'`), causing a name-mismatch against `currentNames` and incorrectly
   deleting emitter-produced files for any component whose name YAML must quote (e.g. `null`,
   `true`, `1`, `A: B`).

2. `cleanup.ts` `hasDesignspecDiscriminator` uses a plain `.includes()` substring check, which
   false-positives on YAML keys like `related_designspec:` (contains the substring
   `designspec:`) combined with any `schemaVersion:` value. A user-parked `.mdx` file with those
   keys in frontmatter can be wrongly deleted.

3. `render.ts` trailing-newline accumulation on repeated re-emits: the file content template
   appends an unconditional `\n` after `bodyResult.body`, but `stripFrontmatter` preserves the
   existing file's trailing `\n` in the body it hands to `spliceReference`. Each re-emit adds
   one extra trailing newline, violating the determinism contract (D5-06, REQ-mdx-emit) and
   producing growing diffs in version control. No existing test detects this.

Three warnings cover an unhandled rejection path, a misleading `EmitResult.removed` entry on
failed deletion, and an incomplete T-5-02 guard that checks only `description` but not
`notes[]` for embedded delimiter text.

---

## Critical Issues

### CR-01: `extractComponentName` silently misidentifies YAML-quoted component names — data loss

**File:** `packages/mdx/src/writer/cleanup.ts:60-65`

**Issue:** `extractComponentName` returns the raw captured text from the YAML line, including
any YAML quotes. When the `yaml` library (with `defaultStringType: 'PLAIN'`) emits a quoted
scalar — which happens for any name that would otherwise be ambiguous YAML (`null`, `true`,
`false`, `yes` without defaultStringType quoting, numeric-looking strings like `1`, `0xff`,
strings containing `:`, `#`, `&`, `*`, `!`) — the function captures `"null"` (with double
quotes) or `"A: B"` instead of the bare string.

The set `currentNames` is built from `strippedIr.components.map(c => c.name)`, which holds the
unquoted TypeScript strings. `currentNames.has('"null"')` returns `false` when the IR has `'null'`,
so the emitter-produced file is treated as an orphan and **deleted on every re-run**. Verified
with the actual `yaml@2.8.4` library:

```
Name: "null"  -> YAML line: `  name: "null"`  -> captured: `"null"` (MISMATCH)
Name: "true"  -> YAML line: `  name: "true"`  -> captured: `"true"` (MISMATCH)
Name: "1"     -> YAML line: `  name: "1"`     -> captured: `"1"`    (MISMATCH)
Name: "A: B"  -> YAML line: `  name: "A: B"`  -> captured: `"A: B"` (MISMATCH)
```

The current regex-based parser is the root cause. A proper fix uses `yaml.parse()`:

**Fix:**
```typescript
import { parse } from 'yaml'

function extractComponentName(yamlText: string): string | null {
  try {
    const parsed = parse(yamlText)
    const name = parsed?.component?.name
    return typeof name === 'string' ? name : null
  } catch {
    return null
  }
}
```

This is safe because the YAML text is already extracted from the file's frontmatter block by
`extractFrontmatterYaml`, which bounds the input. The `yaml` package is already a runtime
dependency.

---

### CR-02: `hasDesignspecDiscriminator` false-positive deletes user-parked `.mdx` files

**File:** `packages/mdx/src/writer/cleanup.ts:51-53`

**Issue:** The discriminator uses a plain `String.prototype.includes` check:

```typescript
return yamlText.includes('designspec:') && yamlText.includes('schemaVersion:')
```

The substring `designspec:` appears inside any YAML key whose name *ends with* `designspec`
followed by `:`. For example:

- A user frontmatter key `related_designspec: Button` produces the YAML text
  `related_designspec: Button`, which contains the substring `designspec:` because the `:` that
  separates key from value immediately follows `designspec` in `related_designspec`.
- If the same file also has `schemaVersion: 2` (a common key in content-management schemas),
  `hasDesignspecDiscriminator` returns `true`.

If `extractComponentName` then finds any 2-space-indented `name:` line whose value is not in
the current IR, the user file is **deleted**. The `schemaVersion:` key is common across many
static-site and documentation schemas (Contentful, Sanity, Eleventy front-matter), making
this a realistic data-loss path.

**Fix:**
```typescript
function hasDesignspecDiscriminator(yamlText: string): boolean {
  // Require 'designspec:' at the START of a line (no prefix) to avoid false-positives on
  // keys like 'related_designspec:' which contain 'designspec:' as a substring.
  return /^designspec:/m.test(yamlText) && yamlText.includes('schemaVersion:')
}
```

Alternatively, use `yaml.parse()` in `extractComponentName` (CR-01 fix) and replace this
function with a structural check: `typeof parsed?.designspec?.schemaVersion === 'number'`.

---

### CR-03: Trailing newline accumulates on each re-emit — determinism contract violated

**File:** `packages/mdx/src/render.ts:101`

**Issue:** The file-content template always appends `\n` after `bodyResult.body`:

```typescript
const fileContent = `---\n${fmYaml}---\n\n${bodyResult.body}\n`
```

On a **first run**: `bodyResult.body` ends with `DELIMITER_END` (no trailing newline), so
`fileContent` ends with `DELIMITER_END\n`. Correct.

On a **re-run**: `writeComponent` reads the existing file (which ends with `DELIMITER_END\n`)
and calls `stripFrontmatter`, which preserves the trailing `\n`. This is passed to
`spliceReference`, whose `String.replace` leaves the `\n` after `DELIMITER_END` intact in the
splice result. `bodyResult.body` therefore ends with `DELIMITER_END\n`. The template adds
another `\n`, so `fileContent` ends with `DELIMITER_END\n\n`.

On the **third run** the file ends with `\n\n`, `stripFrontmatter` preserves both, splice
result ends with `\n\n`, template adds one more → `\n\n\n`. Each re-emit grows the file by
one byte.

This violates the byte-identical determinism contract (D5-06, D5-10, REQ-mdx-emit) and
produces a growing diff in version control on every `designspec pull`. The determinism test
(`tests/emitter/determinism.test.ts`) does not detect this because it runs two **separate fresh
emits** into different directories, never re-emitting into the same directory.

**Fix:** Trim trailing whitespace from `bodyResult.body` before wrapping:

```typescript
// render.ts line 101
const fileContent = `---\n${fmYaml}---\n\n${bodyResult.body.trimEnd()}\n`
```

`String.trimEnd()` normalizes the body's trailing whitespace to exactly zero before the outer
template adds the canonical single `\n`. This is safe for all body content (description,
tables, notes, user-added prose) because the desired output always ends with a single newline.

A companion test should be added to `tests/emitter/roundtrip.test.ts` to assert byte-identical
output after two consecutive re-emits:

```typescript
it('file is byte-identical on consecutive re-emits', async () => {
  await emitter.emit(singleButton, ctx)
  const after1 = fs.readFileSync(path.join(tmpDir, 'button.mdx'))
  await emitter.emit(singleButton, ctx)
  const after2 = fs.readFileSync(path.join(tmpDir, 'button.mdx'))
  expect(after1.equals(after2)).toBe(true)
})
```

---

## Warnings

### WR-01: `fs.writeFile` / `fs.mkdir` errors propagate as unhandled rejections

**File:** `packages/mdx/src/writer/write.ts:63-64`

**Issue:** The `readFile` failure is caught and treated as a first-run scenario, but the
subsequent `fs.mkdir` and `fs.writeFile` calls are not wrapped:

```typescript
if (!dryRun) {
  await fs.mkdir(outDir, { recursive: true })   // not caught
  await fs.writeFile(filePath, fileContent, 'utf8')  // not caught
}
```

A permission error (`EACCES`), a read-only filesystem, or a disk-full condition causes
`writeComponent` to throw. The `emit()` loop in `emitter.ts` does not catch errors from
`writeComponent`. The caller receives an unhandled rejection instead of an `EmitResult` with
an `error` Issue.

The `Emitter.emit` contract (`Promise<EmitResult>`) implies failures should be surfaced as
Issues, not thrown exceptions. Phase 7's CLI is not documented to handle exceptions from
`emit()`.

**Fix:**
```typescript
if (!dryRun) {
  try {
    await fs.mkdir(outDir, { recursive: true })
    await fs.writeFile(filePath, fileContent, 'utf8')
  } catch (err) {
    return {
      filePath,
      issues: [
        ...issues,
        error(
          `failed to write ${path.basename(filePath)}: ${err instanceof Error ? err.message : String(err)}`,
          { componentName: renderInput.component.name },
        ),
      ],
      refusedOverwrite: false,
    }
  }
}
```

---

### WR-02: `fs.unlink` failure silently populates `EmitResult.removed` with paths not deleted

**File:** `packages/mdx/src/writer/cleanup.ts:126-133`

**Issue:** When `fs.unlink` throws, the error is swallowed and the path is still pushed to
`removed[]`:

```typescript
try {
  await fs.unlink(filePath)
} catch {
  // Best-effort — if deletion fails, still record as planned.
}
removed.push(filePath)  // runs regardless of whether unlink succeeded
```

`EmitResult.removed` is the contract Phase 7 uses for change-manifest accounting
(`components.removed`). If the file was not actually deleted (permission error, file locked on
Windows), the manifest records a removal that didn't happen. The file remains on disk, is
detected as emitter-produced on the next run, and the cycle repeats.

The comment justifies this as "best-effort" but does not distinguish between a non-existent
file (which is an acceptable deletion success) and an actual I/O failure. At minimum, an `info`
Issue should be emitted when `unlink` fails; the path should not be in `removed[]`.

**Fix:**
```typescript
let deleted = false
try {
  await fs.unlink(filePath)
  deleted = true
} catch (err) {
  const code = (err as NodeJS.ErrnoException).code
  if (code === 'ENOENT') {
    deleted = true // already gone — treat as success
  } else {
    issues.push(info(
      `failed to delete ${entry}: ${err instanceof Error ? err.message : String(err)}`,
    ))
  }
}
if (deleted) {
  removed.push(filePath)
}
```

---

### WR-03: T-5-02 guard checks `description` but not `notes[]` for embedded delimiter text

**File:** `packages/mdx/src/body/compose.ts:79-87`

**Issue:** The T-5-02 check in `composeBody` only tests the component description:

```typescript
if (
  input.description !== undefined
  && (input.description.includes(DELIMITER_START) || input.description.includes(DELIMITER_END))
) { /* warn */ }
```

`notes[]` entries are also rendered verbatim inside the delimited reference block. A note
containing `<!-- designspec:reference:end -->` will appear between `DELIMITER_START` and
`DELIMITER_END`. On the **next** re-run, `startCount` returns 1 but `endCount` returns 2
(the one embedded in the note plus the real closing marker). This triggers the "multiple
delimiters" edge case (greedy collapse + warn), not the clean single-pair replace. The warn
fires on every subsequent run, and the content inside the note is overwritten as part of the
collapsed span.

The spec (D5-08 edge case 4) scopes the check to "Figma description", but `notes` are also
user-supplied annotations rendered verbatim and pose the same risk.

**Fix:** Extend the T-5-02 check to include all note strings:

```typescript
// In composeBody, after the description check:
for (const note of input.component.notes) {
  if (note.includes(DELIMITER_START) || note.includes(DELIMITER_END)) {
    issues.push(warn(
      `component note contains reserved delimiter; rendering may misparse on re-run`,
      { componentName: input.component.name },
    ))
    break // one warn per component is sufficient
  }
}
```

---

## Info

### IN-01: `detectKebabCollisions` is exported from `emitter.ts` but not part of the D5-02 public surface

**File:** `packages/mdx/src/emitter.ts:52`

**Issue:** `detectKebabCollisions` is declared with `export function`, making it accessible
to any consumer who imports from the internal module path `./emitter.js`. It is correctly
absent from `src/index.ts`. The test imports it via the internal path
(`../../src/emitter.js`), which is acceptable test usage. However, the `export` keyword
signals it is intentionally public at the module level, which may cause confusion in future
maintenance (is it part of the API or not?).

Per D5-02, the only exported symbols should be `mdxEmitter` (runtime) and `MdxEmitterOptions`
(type).

**Fix:** Make the function unexported (module-private) and update the test to import the
internal function differently, or document the internal-export intent with a comment:

```typescript
// emitter.ts: remove `export` keyword
function detectKebabCollisions(componentNames: string[]): Map<string, string[]> {
```

If the function must remain exported for the test, add a comment:
```typescript
/** @internal — exported for unit testing only; not part of the public API (D5-02). */
export function detectKebabCollisions(...)
```

---

### IN-02: Type imports appear before the file-level JSDoc block in `cleanup.ts`

**File:** `packages/mdx/src/writer/cleanup.ts:1-4`

**Issue:** The two `import type` lines precede the file-level documentation comment:

```typescript
import type { EmitContext, Issue } from '@designspec/core'
import type { SerializableIr } from '../frontmatter/stripForEmit.js'
/**
 * cleanup — removes emitter-produced MDX files …
```

Every other source file in the package (and the established pattern from Phase 4) places the
JSDoc block at the very top before any imports. This is likely a placement error from
editing.

**Fix:** Move the `import type` lines below the JSDoc comment:

```typescript
/**
 * cleanup — removes emitter-produced MDX files for components no longer in the IR (D5-13, E4).
 * …
 */
import type { EmitContext, Issue } from '@designspec/core'
import type { SerializableIr } from '../frontmatter/stripForEmit.js'
import { Buffer } from 'node:buffer'
```

---

### IN-03: `render.test.ts` has a gap at test 14 — undocumented missing test

**File:** `packages/mdx/tests/render.test.ts:109`

**Issue:** The test numbering goes 1–13, then jumps to test 15. The VERIFICATION report
notes the gap: "14 `it()` blocks (test 14 absent — gap in numbering)". There is no comment
explaining what test 14 was intended to cover.

Test 15 covers `existingFile` round-trip. A plausible candidate for test 14 would be:
asserting that when `existingFile` is provided **but no description is passed**, the body
starts with `DELIMITER_START` (verifying description-absent behavior for round-trips, which
differs from the first-run path). The `test 2` covers first-run description-absent, but
round-trip description-absent is untested.

**Fix:** Either add the missing test with a descriptive name, or renumber 15 → 14 and add a
comment explaining the intent if the gap was intentional:

```typescript
it('test 14 — round-trip without description: body starts with DELIMITER_START', () => {
  const userFile = `---\nold: yes\n---\n\n${DELIMITER_START}\nOLD\n${DELIMITER_END}`
  const r = renderComponent({
    component: { ...buttonComponent, description: undefined },
    source: stripped.source,
    schemaVersion: 1,
    existingFile: userFile,
  })
  expect(r.refusedOverwrite).toBe(false)
  // Body starts with the start delimiter (no description prefix)
  const body = r.fileContent.split('---\n').slice(2).join('---\n').replace(/^\n+/, '')
  expect(body.startsWith(DELIMITER_START)).toBe(true)
})
```

---

_Reviewed: 2026-05-08T14:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

---

## Re-Review (Iteration 2)

**Re-reviewed:** 2026-05-08T12:27:00Z
**Iteration:** 2 (post-fix verification)
**Files verified:** 5
**Test results:** 122 tests, 16 files — all pass (`pnpm --filter @designspec/mdx test`); 352 tests workspace-wide — all pass (`pnpm test`)

### Fix Verification

**CR-01 (cleanup.ts — yaml.parse for extractComponentName):** CORRECTLY FIXED.

`extractComponentName` now calls `yamlParse(yamlText)` and reads `parsed?.component?.name`,
returning `null` unless `typeof name === 'string'`. Verified: `yaml.parse()` returns the
JavaScript string `"null"` (typeof string) for both `name: "null"` and `name: 'null'` in YAML,
matching the IR's unquoted TypeScript string. The `try/catch` handles malformed YAML. The
`typeof === 'string'` guard handles all non-string parse results (YAML null, number, object,
undefined). The `yamlText` argument is always a bounded string from `extractFrontmatterYaml`
(never `null`), so `yaml.parse(null)` is unreachable.

**CR-02 (cleanup.ts — line-anchored regex for hasDesignspecDiscriminator):** CORRECTLY FIXED.

`/^designspec:/m.test(yamlText)` prevents the `related_designspec:` false-positive that was
the original CR-02 finding. Verified: the regex correctly returns `false` for
`related_designspec: Button\nschemaVersion: 2\n` and `true` for a genuine emitter frontmatter.
The `schemaVersion:` half of the check still uses `.includes()` (see IN-04 below), but this
residual risk is much lower severity than the original CR-02 and does not introduce new
blocking behavior. The dual-layer defence (discriminator + extractComponentName returning null
for files without `component.name`) limits the practical blast radius.

**CR-03 (render.ts — trimEnd() on bodyResult.body):** CORRECTLY FIXED.

`bodyResult.body.trimEnd()` is applied before the outer template adds its canonical `\n`.
Traced through the full re-emit cycle: on second emit, `stripFrontmatter` preserves the
trailing `\n` from the previous file, `spliceReference` leaves it intact, `body` ends with
`END -->\n`; after `trimEnd()` it ends with `END -->`; template adds `\n`; file ends with
exactly one trailing newline — correct. Subsequent emits are identical. The byte-equality
regression test added in `tests/emitter/roundtrip.test.ts` exercises this path end-to-end
and confirms no accumulation occurs. `trimEnd()` is safe for the empty-body case (empty string
trims to empty string, template produces `---\nFM---\n\n\n` — correct single trailing newline).

**WR-01 (write.ts — try/catch around fs.mkdir/fs.writeFile):** CORRECTLY FIXED.

`fs.mkdir` and `fs.writeFile` are now wrapped in a single `try/catch`. On any I/O error the
function returns early with an `error()` Issue in the `issues` array. The `error()` helper
from `@designspec/core` accepts an optional `IssueLocation` object with `componentName?`;
passing `{ componentName: renderInput.component.name }` is type-correct. The `refusedOverwrite:
false` in the error return path is correct — a write failure is not a refusal. The `readFile`
catch block above is intentionally separate and unchanged (its bare `catch` swallowing non-ENOENT
read errors is a pre-existing issue, not introduced by this fix).

**WR-02 (cleanup.ts — removed[] only populated on confirmed deletion):** CORRECTLY FIXED.

`removed.push(filePath)` is now gated by `if (deleted)`. ENOENT on `unlink` sets `deleted =
true` (already gone — treat as success, no regression). Any other error emits an `info` Issue
and leaves `deleted = false`, so the path is not added to `removed[]`. The dryRun path
(line 136–138) pushes to `removed[]` unconditionally, which is correct per D5-14 (dry-run
records planned removals without performing them).

**WR-03 (compose.ts — notes[] T-5-02 guard):** CORRECTLY FIXED.

A `for...of` loop over `input.component.notes` immediately follows the existing description
check. It emits a single `warn` Issue on the first note containing a delimiter literal, then
`break`s. Verified: empty `notes[]` produces no issues; two bad notes produce exactly one warn
(the `break` fires after the first match). The guard is placed correctly — before
`renderReferenceBlock` which embeds the notes in the output — so the warn is always issued
before the problematic content is rendered.

---

### New Findings From Fixes

**WARNING IN-04 (residual): `hasDesignspecDiscriminator` — `schemaVersion:` still uses `.includes()` — same substring class as original CR-02**

**File:** `packages/mdx/src/writer/cleanup.ts:55`

**Severity:** WARNING

**Issue:** The CR-02 fix correctly line-anchored the `designspec:` check with `/^designspec:/m`.
However, the second half of the discriminator still uses a plain substring check:

```typescript
return /^designspec:/m.test(yamlText) && yamlText.includes('schemaVersion:')
```

`yamlText.includes('schemaVersion:')` matches any key whose name *contains* the substring
`schemaVersion` followed immediately by `:`. A key named `my_schemaVersion: 2` or
`api_schemaVersion: 3` satisfies this check. Combined with the now-hardened `designspec:` check,
the false-positive path requires a user file with: (1) a top-level `designspec:` YAML key AND
(2) a key containing `schemaVersion:` as a substring AND (3) a `component.name` value that
matches no current IR component. This is a narrower attack surface than the original CR-02
(which only required `related_designspec:` + `schemaVersion:`), but the pattern is structurally
identical.

The CR-02 fix recommendation noted the preferred full fix:
```typescript
// Structural check — eliminates both substring risks
function hasDesignspecDiscriminator(yamlText: string): boolean {
  try {
    const parsed = yamlParse(yamlText)
    return typeof parsed?.designspec?.schemaVersion === 'number'
  } catch {
    return false
  }
}
```

This is safe because `yamlParse` is already imported for CR-01 and `yamlText` is always a
bounded string. The structural check is also semantically tighter: it requires the value to be
a number (matching the emitter's output) rather than any key with the substring.

**Fix:** Replace `yamlText.includes('schemaVersion:')` with the structural `yaml.parse()` check
shown above, completing the CR-02 fix consistently with the approach taken for CR-01.

---

**Overall iteration 2 status: CLEAN (no new blockers; one new Warning carried forward from incomplete CR-02 fix)**

The three original critical issues are correctly resolved. The three original warnings are
correctly resolved. No fixes introduce incorrect behavior or new security vulnerabilities.
The single new finding (IN-04) is a WARNING — the residual `schemaVersion:` substring check
has the same pattern as CR-02 but a much lower practical trigger probability. It does not
block shipping.

---

_Re-reviewed: 2026-05-08T12:27:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard (iteration 2)_
