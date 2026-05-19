---
phase: 09-documentation-worked-example
plan: 04
subsystem: docs
tags: [docs, transforms, pipeline, ADR-0004, D-15, D-16, D-17]

# Dependency graph
requires:
  - phase: 03-pipeline-built-in-transforms
    provides: filter / rename / groupVariants / annotate built-ins and the Transform / TransformContext public surface that this doc describes
  - phase: 08.1-figma-plugin-and-source-artifacts
    provides: `c.source.figmaName` access pattern (canonical pre-rename matching surface used in the inline-filter idiom)
provides:
  - docs/transforms.md (canonical user-facing reference for writing pipeline transforms — one of the four docs/ deliverables per D-01)
  - The Transform = (ir, ctx) => Ir contract documented with v1 constraints (pure, synchronous, no log side-effects, no FS or network)
  - The four built-ins each documented with Signature → Example → When-to-use
  - User-authored inline-transform worked snippet plus a named-export Transform example
  - V2-async-transforms deferral statement with module-scope async workaround pattern
affects:
  - 09-05 (root README rewrite — links into docs/transforms.md from the "what next" pointer block per D-02/D-19)
  - 09-08 (docs/README.md reading-order update — adds docs/transforms.md to the user-facing section per D-03)
  - 09-07 (docs/configuration.md — its `pipeline: Transform[]` section forward-links to docs/transforms.md as the contract owner per Pattern G)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pattern A (ADR anchor blockquote): docs/transforms.md leads with > Pipeline shape recorded in ADR-0004 …"
    - "Pattern E (template-as-canon): all built-in examples mirror packages/cli/src/templates/designspec.config.template.ts:78-84 verbatim; the inline-filter idiom mirrors L22-25 with c.source.figmaName"
    - "Pattern G (contract ownership): docs/transforms.md owns the Transform contract; docs/configuration.md will own the call-site shape (`pipeline: Transform[]`)"

key-files:
  created:
    - docs/transforms.md
  modified: []

key-decisions:
  - "Documented `Transform` import from `@designspec/core` rather than `designspec`. The CLI barrel's public-surface test (packages/cli/src/index.ts:13-25) locks the runtime surface to defineConfig + transforms + types only; Transform is a core-package type re-exported there, not at the CLI level. Plan referenced `import type { Transform } from 'designspec'` — switched to `@designspec/core` to match the actual codebase and the locked surface."
  - "Documented `groupVariants` with its real two-arg shape (`match` + `into.{name,axes[]}`) rather than the misleading `transforms.groupVariants({})` form from the template. The template form is commented-out scaffolding that hints at the namespace, not a runnable call — `groupVariantsHelper` requires axes. Kept the commented-out template form as the literal mirror per Pattern E and added a runnable example beneath it."
  - "Listed the convenience helpers `warn` / `error` / `info` as package-level exports from `@designspec/core` (which is what the code does — packages/core/src/index.ts:38), not as methods on `ctx`. Plan PATTERNS text was ambiguous (`ctx.warn` vs package-level `warn`); grounded the doc in the actual export surface."

patterns-established:
  - "Reference-doc voice: each built-in section uses Signature (ts-fenced block) → Example (mirrors template idiom) → When to use (one paragraph). Mirrors the technical-spec § Transforms L676-681 style."
  - "Forward-link discipline: the See also section links into configuration.md, mdx-format.md, designer-guidelines.md, ADR-0004, and backlog.md — establishing the cross-doc graph the rest of Phase 9 plans will plug into."

requirements-completed: []

# Metrics
duration: ~20min
completed: 2026-05-19
---

# Phase 09 Plan 04: docs/transforms.md Summary

**Canonical user-facing reference for writing pipeline transforms — Transform contract, the four built-ins (filter/rename/groupVariants/annotate), a worked authoring example, and the V2-async-transforms deferral — all anchored to ADR-0004.**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-05-19T06:25Z
- **Completed:** 2026-05-19T06:45Z
- **Tasks:** 2 / 2
- **Files modified:** 1 (new file)

## Accomplishments

- New canonical doc `docs/transforms.md` (204 lines, two-task build).
- `## The contract` documents `Transform = (ir, ctx) => Ir` verbatim with `TransformContext` shape and four v1 constraints (pure, synchronous, no log side-effects, no FS or network). "Pure function" framing stated 5× — load-bearing per ADR-0004 / D-16.
- `## Built-in transforms` covers `filter`, `rename`, `groupVariants`, `annotate` — each with real signature from the codebase, an example mirroring `packages/cli/src/templates/designspec.config.template.ts:78-84`, and a "When to use" paragraph.
- `## Authoring your own transform` ships both the inline-filter idiom (mirroring template L22-25 with `c.source.figmaName`) and a fully-named-export `Transform` example (`markLegacyDeprecated`) plus a pre-flight checklist.
- `## Async transforms` documents V2-async-transforms deferral with the module-scope `await readFile(...)` workaround.
- `## See also` forward-links to `configuration.md`, `mdx-format.md`, `designer-guidelines.md`, `adr/0004-functional-pipeline.md`, `backlog.md`.

## Task Commits

1. **Task 1: Author docs/transforms.md — contract + four built-ins** — `f6d2ca7` (docs)
2. **Task 2: Append authoring + async + see-also** — `3da4582` (docs)

## Files Created/Modified

- `docs/transforms.md` — new canonical reference; 204 lines covering H1 lede, ADR-0004 anchor, contract, four built-ins, authoring, async deferral, see-also.

## Decisions Made

- **Transform type import source switched from `designspec` to `@designspec/core`.** The CLI barrel exports only `defineConfig` + `transforms` + selected types (`Config`, `ResolvedConfig`, `ChangeManifest*`); `Transform` lives on the core package. Plan text said `import type { Transform } from 'designspec'` — corrected in the doc to match the actual public surface (and avoid breaking the public-surface test under `packages/cli/tests/public-surface.test.ts`).
- **`groupVariants` example shows both the template's commented-out hint and a runnable two-arg form.** The bare `transforms.groupVariants({})` form from `designspec.config.template.ts:82` is not a valid call (the helper requires `match` and `into.axes`); doc keeps the commented-out template line for Pattern E fidelity and adds a runnable example so readers don't paste broken code.
- **Convenience issue helpers (`warn`/`error`/`info`) sourced from `@designspec/core`.** They are top-level exports from `@designspec/core` (re-exported nowhere else); the doc consistently shows `ctx.report(warn(msg, loc?))` rather than `ctx.warn(msg, loc?)` to match the API.

## Deviations from Plan

The plan's prose hints had two minor inaccuracies that needed correction in the doc to keep the contract truthful. Both were Rule 1 fixes (correctness — code-doc divergence would be a documentation bug):

### Auto-fixed Issues

**1. [Rule 1 - Bug] Plan referenced `import type { Transform } from 'designspec'`; corrected to `@designspec/core`.**
- **Found during:** Task 2 (Authoring section example).
- **Issue:** Plan PATTERNS / Task 2 action specified `import type { Transform } from 'designspec'` for the named-export Transform example. The CLI public-surface barrel (`packages/cli/src/index.ts`) only exports `defineConfig`, `transforms`, and the `Config`/`ResolvedConfig`/`ChangeManifest*` types — `Transform` is not re-exported there. The locked public-surface test would have rejected a doc claim that `designspec` exports `Transform`.
- **Fix:** Doc imports `Transform` from `@designspec/core` (matches every in-tree usage at `packages/cli/tests/fixtures/configs/valid-minimal.config.ts:1`, `packages/figma/src/transforms/inferTokens.ts:28`, etc.).
- **Files modified:** `docs/transforms.md`.
- **Verification:** `grep -rn "import type.*Transform" packages/` shows all real usages import from `@designspec/core`; no usage imports `Transform` from `designspec`.
- **Committed in:** `3da4582` (Task 2 commit).

**2. [Rule 2 - Missing Critical] Documented `groupVariants` real signature beyond the misleading `({})` template form.**
- **Found during:** Task 1 (Built-in transforms section).
- **Issue:** Plan asked the example to mirror `transforms.groupVariants({})` from `designspec.config.template.ts:82`. That form is invalid — `GroupVariantsOpts` requires `match` and `into.{name, axes[]}` (length ≥ 1). A user pasting that example would hit a TypeScript error at first compile and a runtime error if types were stripped. Critical for correctness of the canonical reference.
- **Fix:** Doc keeps the commented-out `// transforms.groupVariants({})` line for Pattern E fidelity (it is verbatim what the template scaffolds), and adds a runnable two-arg example with `match`, `into.name`, and a single `AxisSpec` in `into.axes`. The "Note" prose explicitly says the default normalizer handles native Figma component sets, so users seldom need to call it themselves — the runnable example covers the custom-regrouping case the transform actually exists for.
- **Files modified:** `docs/transforms.md`.
- **Verification:** Signature in the doc's ts-fenced block matches `GroupVariantsOpts` in `packages/core/src/transforms/groupVariants.ts:44-51` verbatim (interface shape, `axes: Array<...>` syntax).
- **Committed in:** `f6d2ca7` (Task 1 commit).

---

**Total deviations:** 2 auto-fixed (1 bug correction, 1 missing critical signature data).
**Impact on plan:** Both fixes preserve correctness of the canonical reference; scope unchanged. No new sections, no new files, no plan-text rewrites needed downstream.

## Issues Encountered

None. The codebase's transform exports and `TransformContext` shape are stable and well-documented in the source; the plan's PATTERNS section provided sufficient structural guidance.

## User Setup Required

None — docs-only change.

## Next Phase Readiness

- `docs/transforms.md` is in place and ready to be linked from:
  - `docs/README.md` user-facing section (Plan 09-08).
  - Root `README.md` "what next" pointer block (Plan 09-05).
  - `docs/configuration.md` `pipeline: Transform[]` section (Plan 09-07).
- All forward-links from `docs/transforms.md` resolve to either existing files (`adr/0004-functional-pipeline.md`, `backlog.md`) or planned-next files (`configuration.md`, `mdx-format.md`, `designer-guidelines.md` — landing in plans 09-06, 09-07, and 09-08 respectively). No broken links at merge time as long as the dependent plans land in this phase.
- Self-check: PASSED. File exists at `docs/transforms.md`; commits `f6d2ca7` and `3da4582` are reachable on this worktree branch.

## Self-Check: PASSED

- `docs/transforms.md` exists (204 lines).
- Both task commits are present in `git log` on `worktree-agent-a4f3a3fa3016a33e2`:
  - `f6d2ca7 docs(09-04): author docs/transforms.md contract + four built-ins`
  - `3da4582 docs(09-04): append authoring + async + see-also to docs/transforms.md`
- All `<verify>` automated checks for both tasks pass; all `<verification>` items at plan level pass.

---
*Phase: 09-documentation-worked-example*
*Plan: 04*
*Completed: 2026-05-19*
