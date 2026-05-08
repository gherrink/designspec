---
phase: 05-mdx-emitter
fixed_at: 2026-05-08T12:22:30Z
review_path: .planning/phases/05-mdx-emitter/05-REVIEW.md
iteration: 1
findings_in_scope: 6
fixed: 6
skipped: 0
status: all_fixed
iteration_2:
  fixed_at: 2026-05-08T12:30:00Z
  findings_in_scope: 1
  fixed: 1
  skipped: 0
  status: all_fixed
---

# Phase 5: Code Review Fix Report

**Fixed at:** 2026-05-08T12:22:30Z
**Source review:** .planning/phases/05-mdx-emitter/05-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 6 (CR-01, CR-02, CR-03, WR-01, WR-02, WR-03)
- Fixed: 6
- Skipped: 0

## Fixed Issues

### CR-01 + CR-02 + WR-02: cleanup.ts — discriminator and deletion correctness

**Files modified:** `packages/mdx/src/writer/cleanup.ts`
**Commit:** 2358cad
**Applied fix:**

CR-01 — Replaced the regex-based `extractComponentName` with a `yaml.parse()`
implementation. Added `import { parse as yamlParse } from 'yaml'`. The new function
parses the full frontmatter YAML and reads `parsed?.component?.name`, returning
`null` on any parse error. This correctly handles YAML-quoted scalars (`"null"`,
`"true"`, `"1"`, `"A: B"`) that the yaml library emits for ambiguous names, which
the old regex captured verbatim including their surrounding quotes — causing
false-mismatch against `currentNames` and wrongly deleting emitter-produced files.

CR-02 — Changed `hasDesignspecDiscriminator` from
`yamlText.includes('designspec:')` to `/^designspec:/m.test(yamlText)`. The
line-anchored regex avoids false-positives on YAML keys like `related_designspec:`
whose value contains `designspec:` as a substring. Updated the doc comment to
explain the reason.

WR-02 — Restructured the cleanup deletion block so that `removed.push(filePath)`
is only called when the file was actually deleted (or already gone — ENOENT).
Failed deletions (EACCES, locked file on Windows, etc.) now emit an `info` Issue
with the error message instead of silently recording a removal that did not happen.
The dryRun path is separated cleanly: it pushes to `removed[]` without attempting
to delete, matching the D5-14 contract.

---

### CR-03: render.ts — trailing newline accumulation on re-emit

**Files modified:** `packages/mdx/src/render.ts`, `packages/mdx/tests/emitter/roundtrip.test.ts`
**Commit:** 6c44270
**Applied fix:**

Changed the file-content assembly template in `render.ts` line 101:
```
const fileContent = `---\n${fmYaml}---\n\n${bodyResult.body}\n`
```
to:
```
const fileContent = `---\n${fmYaml}---\n\n${bodyResult.body.trimEnd()}\n`
```

The `.trimEnd()` call normalises any trailing whitespace from `bodyResult.body`
before the outer template adds the canonical single `\n`. On re-emits,
`stripFrontmatter` was preserving the existing file's trailing `\n` which then
survived through `spliceReference`, causing each re-emit to add one more byte.
`trimEnd()` cuts this accumulation at the source.

Added a new test `'file is byte-identical on consecutive re-emits (CR-03
determinism guard)'` to `tests/emitter/roundtrip.test.ts` that:
1. Does a fresh emit
2. Re-emits into the same directory
3. Asserts `Buffer.equals()` on both reads

This test would have detected the regression on the original code.

**Tests added:** 1 new test in `tests/emitter/roundtrip.test.ts`

---

### WR-01: write.ts — fs.mkdir/fs.writeFile errors propagated as unhandled rejections

**Files modified:** `packages/mdx/src/writer/write.ts`
**Commit:** 05fbd10
**Applied fix:**

Added `import { error } from '@designspec/core'` to `write.ts`. Wrapped the
`fs.mkdir` + `fs.writeFile` calls in a try/catch block. On any I/O error (EACCES,
disk-full, read-only filesystem), the function now returns early with an `error()`
Issue in the `issues` array rather than throwing. This surfaces the failure
through `EmitResult.issues` as the `Emitter.emit` contract implies, rather than
as an unhandled rejection that bypasses the emit loop.

---

### WR-03: compose.ts — T-5-02 guard missing notes[] check

**Files modified:** `packages/mdx/src/body/compose.ts`
**Commit:** 4b6d4ad
**Applied fix:**

Added a `for...of` loop immediately after the existing description delimiter
check. The loop iterates `input.component.notes` and emits a single `warn` Issue
if any note contains `DELIMITER_START` or `DELIMITER_END`, then `break`s (one
warn per component is sufficient, matching the description guard behaviour).

This covers the case where a note containing `<!-- designspec:reference:end -->`
would cause `endCount=2` on the next re-run, triggering the greedy-collapse path
and overwriting the note's content. The spec decision D5-08 edge case 4 scoped
the check to "Figma description" but notes[] are equally rendered verbatim inside
the delimited region and pose the same risk.

---

## Skipped Issues

None — all 6 in-scope findings were successfully fixed.

---

## Test Results

**Before fixes:** 121 tests in `@designspec/mdx`
**After fixes:** 122 tests in `@designspec/mdx` (+1 CR-03 byte-equality regression guard)
**Full workspace:** 352 tests passing (all packages)

All tests pass after fixes: `pnpm --filter @designspec/mdx test` and `pnpm test` both green.

---

_Fixed: 2026-05-08T12:22:30Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_

---

## Iteration 2 — IN-04 Residual Fix

**Fixed at:** 2026-05-08T12:30:00Z
**Source review:** Re-review iteration 2 section of 05-REVIEW.md (new finding IN-04)
**Iteration:** 2

**Summary:**
- Findings in scope: 1 (IN-04)
- Fixed: 1
- Skipped: 0

### IN-04: `hasDesignspecDiscriminator` — structural schemaVersion check completes CR-02

**Files modified:** `packages/mdx/src/writer/cleanup.ts`
**Commit:** d40313c
**Applied fix:**

Replaced the residual `.includes('schemaVersion:')` substring match in
`hasDesignspecDiscriminator` with a full structural `yaml.parse()` check:

```ts
function hasDesignspecDiscriminator(yamlText: string): boolean {
  try {
    const parsed = yamlParse(yamlText)
    return typeof parsed?.designspec?.schemaVersion === 'number'
  }
  catch {
    return false
  }
}
```

The original CR-02 fix anchored `designspec:` with `/^designspec:/m` (line-anchored
regex) to prevent the `related_designspec:` false-positive, but left the second half
of the check as `yamlText.includes('schemaVersion:')`. This still matched any key
whose name contains the substring `schemaVersion:` (e.g. `my_schemaVersion: 3`).

The structural check eliminates this residual risk: `yamlParse()` resolves the YAML
structure, and `typeof parsed?.designspec?.schemaVersion === 'number'` requires the
value to be a number nested directly under the `designspec` mapping — exactly what
the emitter writes (`schemaVersion: 1`). Keys at other paths or with string values
return `false`.

`yamlParse` is already imported (added for CR-01); no new dependency. The JSDoc
comment was updated to describe the IN-04 rationale alongside the prior CR-02 note.

**Test results:** 122 tests (`@designspec/mdx`) — all pass. 352 tests (workspace) — all pass.

---

_Fixed: 2026-05-08T12:30:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 2_
