---
phase: 01-repo-scaffolding
plan: 02
subsystem: infra
tags: [typescript, tsconfig, nodenext, tsup, scaffolding]

# Dependency graph
requires:
  - phase: 01-repo-scaffolding (PLAN 01)
    provides: Root package.json, pnpm-workspace.yaml, .npmrc, .nvmrc, .gitattributes, .gitignore, pnpm-lock.yaml — i.e. an empty pnpm 10.33.4 monorepo shell with TypeScript 5.9.3 declared as a devDependency.
provides:
  - Single `tsconfig.base.json` at repo root with the locked-pin compiler surface (NodeNext module + moduleResolution, target ES2022, strict, noUncheckedIndexedAccess, verbatimModuleSyntax, isolatedModules, declaration:false).
  - Type-check foundation: per-package tsconfigs (PLAN 03) extend this base via `extends: "../../tsconfig.base.json"`; tsc emits no declarations (tsup owns dual `.d.mts`/`.d.cts` emit).
  - Drift-free per-package compilerOptions: PLAN 03's per-package configs only override `rootDir`/`outDir`/`include`/`exclude`.
affects: [01-03, 01-04, 01-05, 01-06, 01-07, 01-08, 02, 03, 04, 05, 06, 07, 08]

# Tech tracking
tech-stack:
  added: []  # No new packages; consumes typescript@5.9.3 already declared in PLAN 01.
  patterns:
    - "Single shared tsconfig.base.json extended by every package — no per-package compilerOptions drift (D1-06 / RESEARCH Pattern 3)."
    - "module: NodeNext + moduleResolution: NodeNext aligns the TypeScript resolver with native Node ESM and the published exports map (Pitfall 1 mitigation)."
    - "declaration: false delegates declaration emit to tsup's outExtension callback (.d.mts / .d.cts) — PLAN 03 wires this."
    - "verbatimModuleSyntax: true forces explicit `import type` distinctions, preventing accidental runtime imports of types in dual ESM/CJS emit."
    - "No composite/incremental/tsBuildInfoFile — D1-06 explicitly defers project references in v1; per-package `tsc --noEmit` is the typecheck gate (Pitfall 6)."

key-files:
  created:
    - tsconfig.base.json
  modified: []

key-decisions:
  - "Used RESEARCH.md Pattern 3 verbatim (D1-05 plus the additional verbatimModuleSyntax/isolatedModules/lib/forceConsistentCasingInFileNames safety options the pattern adds)."
  - "Did NOT add composite, incremental, tsBuildInfoFile, paths, outDir, rootDir, or include at the base level — these belong in per-package configs (PLAN 03) per <action> directive."
  - "Did NOT add `references` — D1-06 explicitly defers TypeScript project references for Phase 1; reintroducing them would force --build semantics on every typecheck."
  - "lib: [\"ES2022\"] only — no DOM/WebWorker; all five packages are server-side Node libraries."

patterns-established:
  - "Pattern 3 (RESEARCH.md): tsconfig.base.json with NodeNext + ES2022 + strict-mode-plus surface — every package's tsconfig.json will extend this."
  - "exclude only `**/node_modules` and `**/dist` at the base level — per-package overrides are forbidden by convention."

requirements-completed: [REQ-non-functional]

# Metrics
duration: 4m
completed: 2026-05-07
---

# Phase 1 Plan 02: tsconfig.base.json Summary

**Shared TypeScript compiler surface for the monorepo: NodeNext module+resolution, ES2022 target, strict + noUncheckedIndexedAccess, declaration delegated to tsup, no project references — verified by `tsc --showConfig` (TypeScript 5.9.3) parsing cleanly.**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-05-07T06:33:54Z (worktree dispatch)
- **Completed:** 2026-05-07T06:37:48Z
- **Tasks:** 1
- **Files created:** 1 (`tsconfig.base.json`)

## Accomplishments

- `tsconfig.base.json` shipped at repo root with the exact 15-field `compilerOptions` plus `exclude` from RESEARCH.md Pattern 3 (verbatim).
- Verified `pnpm exec tsc --showConfig --project tsconfig.base.json` exits 0 — tsc parses the config cleanly and echoes `moduleResolution: nodenext` (lowercased, as the plan's verification step predicted).
- Confirmed TypeScript version is `5.9.3` (matches the locked `^5.9.0` pin from PLAN 01's `package.json`).
- All eleven `<acceptance_criteria>` jq assertions pass: `module=NodeNext`, `moduleResolution=NodeNext`, `target=ES2022`, `strict=true`, `noUncheckedIndexedAccess=true`, `declaration=false`, `verbatimModuleSyntax=true`, `isolatedModules=true`, no `composite`, no `references`, exclude contains both `**/node_modules` and `**/dist`.

## Task Commits

Atomic per-task commits:

1. **Task 1: Write `tsconfig.base.json`** — `5a7c64d` (feat)

_(No metadata commit in parallel-executor mode — orchestrator owns STATE.md / ROADMAP.md updates after wave merge.)_

## Files Created/Modified

- `tsconfig.base.json` — 20 lines. Single root-level TypeScript configuration extended by every per-package `tsconfig.json`. Pins NodeNext module + moduleResolution (Pitfall 1 mitigation), ES2022 target, strict+noUncheckedIndexedAccess+verbatimModuleSyntax+isolatedModules. `declaration: false` because tsup emits the declarations (PLAN 03's `outExtension` callback writes `.d.mts`/`.d.cts`). `exclude: ["**/node_modules", "**/dist"]` and nothing else (per-package configs add `include`/`outDir`/`rootDir`).

### Exact content

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noUncheckedIndexedAccess": true,
    "declaration": false,
    "declarationMap": false,
    "sourceMap": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "lib": ["ES2022"]
  },
  "exclude": ["**/node_modules", "**/dist"]
}
```

### tsc --showConfig output (key fields)

```
target:                          es2022
module:                          nodenext
moduleResolution:                nodenext
strict:                          true
noUncheckedIndexedAccess:        true
declaration:                     false
verbatimModuleSyntax:            true
isolatedModules:                 true
sourceMap:                       true
esModuleInterop:                 true
skipLibCheck:                    true
forceConsistentCasingInFileNames: true
resolveJsonModule:               true
lib:                             ["es2022"]
```

`tsc` lowercases the enum values when echoing — expected per the plan's `<verification>` block.

## Decisions Made

- **No `composite`, `incremental`, or `tsBuildInfoFile`** — D1-06 explicitly defers TypeScript project references in v1. Adding `composite` would force `--build` semantics on every typecheck and complicate `pnpm -r typecheck` (PLAN 04).
- **No `paths`** — v1 cross-package imports use `workspace:*` + the package name; path aliases are deliberately avoided per the plan's `<action>`.
- **No `outDir`/`rootDir`/`include` at the base level** — these belong in per-package configs (PLAN 03 / RESEARCH Pattern 4).
- **`lib: ["ES2022"]` only** — five server-side Node libraries; DOM/WebWorker libs are intentionally excluded.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Ran `pnpm install --frozen-lockfile --ignore-scripts` to populate `node_modules` so `tsc --showConfig` could run**

- **Found during:** Task 1 verification step (`pnpm exec tsc --showConfig --project tsconfig.base.json`)
- **Issue:** This is a fresh git worktree branched from PLAN 01's tip commit (`0a297ff`). `node_modules/` is gitignored, so it does not carry over from the parent checkout. `pnpm exec tsc` therefore failed with `ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL: Command "tsc" not found`. The plan's `<verify><automated>` block and `<acceptance_criteria>` both require the `tsc --showConfig` exit-0 assertion, so the verification step is blocked until dependencies are installed.
- **Fix:** Ran `pnpm install --frozen-lockfile --ignore-scripts`. The lockfile is up-to-date, all 509 packages reuse the pnpm store, and 10 devDependencies install in 1.5s. `--ignore-scripts` mirrors the same accommodation PLAN 01-01 documented (the worktree shares `core.hooksPath` with the parent repo, which makes the lefthook `prepare` script fail; we don't need lefthook installed for this plan's verification).
- **Files modified:** None tracked. Only `node_modules/` (gitignored) was created; `pnpm-lock.yaml` was already up-to-date and unchanged.
- **Verification:** `pnpm exec tsc --version` → `5.9.3`; `pnpm exec tsc --showConfig --project tsconfig.base.json` exits 0; `git status --porcelain | grep -E '(node_modules|\\.pnpm-store)'` is empty.
- **Committed in:** N/A (no source-file change; only an environment accommodation).

---

**Total deviations:** 1 auto-fixed (Rule 3 — environment-blocking, identical to PLAN 01-01's worktree-env accommodation).
**Impact on plan:** None — the deviation is purely a worktree-environment bootstrap step. The committed file matches the plan's `<action>` byte-for-byte.

## Issues Encountered

- **`pnpm exec tsc` failed initially** because the fresh worktree had no `node_modules/` (gitignored). Resolved with the Rule 3 deviation above.
- **`tsc --showConfig` resolved one default file (`docs/examples/designspec.config.ts`).** This is expected: the base tsconfig deliberately omits `include`/`files` (those live in per-package configs). tsc therefore falls back to its default file resolution from cwd. Per-package tsconfigs (PLAN 03) will set `rootDir: "src"` + `include: ["src/**/*"]`, which constrains resolution to each package's source. No action required.

## Threat Surface Notes

The plan's `<threat_model>` listed two threats; both dispositions are `mitigate` and both mitigations land in this plan's single output:

- **T-01-02-01 (Tampering, published types resolution):** mitigated by `module: NodeNext` + `moduleResolution: NodeNext`. The TypeScript resolver now agrees with native Node ESM and bundlers; combined with the types-first `exports` map (PLAN 03), this forecloses the FalseESM-CJS class of bugs. No new tampering surface introduced.
- **T-01-02-02 (Repudiation / drift, base config drift):** mitigated by shipping a single `tsconfig.base.json` extended by every package — a future option change applies uniformly. PLAN 03 will document the empty per-package `compilerOptions` (other than `rootDir`/`outDir`).

No new threat surface introduced beyond those already in the plan's register.

## User Setup Required

None — this plan is a pure file-creation step. No external services, credentials, or environment variables required.

## Next Phase Readiness

**Ready for downstream Wave 1+ plans** (specifically PLAN 03):

- PLAN 03 will create `packages/<name>/tsconfig.json` × 5, each containing `extends: "../../tsconfig.base.json"` plus `rootDir`/`outDir`/`include`/`exclude` only. The `extends.*tsconfig\.base\.json` link defined in this plan's `must_haves.key_links` is now ready to be referenced.
- PLAN 04 (`pnpm -r typecheck`) will run `tsc --noEmit` per package against the merged config (per-package + base) — the base config's `declaration: false` ensures tsc never tries to emit declarations, leaving that responsibility to tsup (PLAN 03).
- PLAN 03's tsup configs depend on the same NodeNext resolution semantics this base config locks in (Pitfall 1 — without aligned resolution, the published `exports` map would resolve to non-existent declaration files at install time).

**No blockers carried forward.** The worktree-environment install accommodation (Rule 3 deviation) is environmental, identical to PLAN 01-01's, and does not affect downstream plans running outside the worktree.

---

## Self-Check: PASSED

Verified after writing this SUMMARY:

**Files exist:**
- `tsconfig.base.json` — FOUND
- `.planning/phases/01-repo-scaffolding/01-02-SUMMARY.md` — FOUND (this file)

**Commits exist (`git log --oneline -3`):**
- `5a7c64d` — FOUND (Task 1: feat(01-02): add tsconfig.base.json shared compiler options)
- `0a297ff` — FOUND (PLAN 01-01 base — `docs(01-01): complete repo-scaffolding workspace shell plan`)

**Acceptance criteria (all 11 from `<acceptance_criteria>`):**
- File exists at repo root — PASSED
- `jq -r '.compilerOptions.module'` → `NodeNext` — PASSED
- `jq -r '.compilerOptions.moduleResolution'` → `NodeNext` — PASSED
- `jq -r '.compilerOptions.target'` → `ES2022` — PASSED
- `jq -e '.compilerOptions.strict == true'` exit 0 — PASSED
- `jq -e '.compilerOptions.noUncheckedIndexedAccess == true'` exit 0 — PASSED
- `jq -e '.compilerOptions.declaration == false'` exit 0 — PASSED
- `jq -e '.compilerOptions.verbatimModuleSyntax == true'` exit 0 — PASSED
- `jq -e '.compilerOptions.isolatedModules == true'` exit 0 — PASSED
- `jq -e '.compilerOptions | has("composite") | not'` exit 0 — PASSED (no composite — D1-06)
- `jq -e '.exclude | index("**/node_modules") and index("**/dist")'` exit 0 — PASSED
- `pnpm exec tsc --showConfig --project tsconfig.base.json` exit 0 — PASSED (TypeScript 5.9.3)

---
*Phase: 01-repo-scaffolding*
*Completed: 2026-05-07*
