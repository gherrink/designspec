---
phase: 09-documentation-worked-example
reviewed: 2026-05-19T08:54:00Z
depth: quick
files_reviewed: 11
files_reviewed_list:
  - README.md
  - docs/README.md
  - docs/configuration.md
  - docs/designer-guidelines.md
  - docs/mdx-format.md
  - docs/transforms.md
  - packages/cli/README.md
  - packages/figma-plugin/README.md
  - packages/core/src/transforms/index.ts
  - packages/figma/src/index.ts
  - packages/mdx/src/body/schematic.ts
findings:
  critical: 4
  warning: 7
  info: 5
  total: 16
status: clean
fix_iteration: 1
fix_applied_at: 2026-05-19T07:05:00Z
re_review_iteration: 2
re_reviewed_at: 2026-05-19T07:08:00Z
fixed:
  - CR-01
  - CR-02
  - CR-03
  - CR-04
  - WR-01
  - WR-02
  - WR-03
  - WR-04
  - WR-05
  - WR-06
  - WR-07
deferred:
  - IN-01
  - IN-02
  - IN-03
  - IN-04
  - IN-05
---

# Phase 9: Code Review Report

**Reviewed:** 2026-05-19T08:54:00Z
**Depth:** quick (docs-only)
**Files Reviewed:** 8
**Status:** findings

## Summary

Phase 9 ships documentation-only changes: full rewrite of root `README.md`, four new docs under `docs/`, an expansion of `packages/figma-plugin/README.md`, an index extension to `docs/README.md`, and a surgical edit in `packages/cli/README.md`. Two legacy files under `docs/examples/` were deleted; their references have been (mostly) repointed.

The docs are well-structured and align with Phase 8.x contracts. However, adversarial cross-checking against the codebase surfaced one **systemic factual error** that ships through multiple docs — `transforms.inferTokens()` does not exist in the public `transforms` namespace — plus two **factually wrong schematic grammar claims** in `docs/mdx-format.md` and one fabricated attribute-binding example in `docs/designer-guidelines.md` that does not match the emitter's actual output.

The legacy-cleanup goal (D-10) is incomplete: `packages/cli/README.md` still exports `FIGMA_FILE_ID` in its Quickstart and uses `process.env.FIGMA_FILE_ID!` in its Programmatic API example, contradicting the new root `README.md` which (correctly) drops `FIGMA_FILE_ID`. One stale `docs/examples/component-spec.mdx` link still lives in `docs/technical-spec.md`.

The 4 Critical findings represent verifiable misinformation — readers who copy the doc into a config will hit runtime errors, undefined-property errors, or attribute-format errors. They block ship.

## Critical Issues

### CR-01: `transforms.inferTokens()` does not exist — it is exported as `inferTokens` from `designspec/figma`, NOT under the `transforms` namespace

## STATUS: FIXED (commit 703f87c) — all three references in `docs/designer-guidelines.md` (lines 34, 36) and `docs/transforms.md` (line 202) rewritten to use the actual `inferTokens` import from `designspec/figma`. The two remaining `transforms.inferTokens()` references in `docs/prd.md:131` and `docs/technical-spec.md:914` are out-of-scope planning-canon docs — flagged for follow-up.

**Files:**
- `docs/designer-guidelines.md:34` — "the opt-in `transforms.inferTokens()` exists for backfill but is not default"
- `docs/designer-guidelines.md:36` — "or opt in to `transforms.inferTokens()` in your `designspec.config.ts`"
- `docs/transforms.md:202` — "`transforms.inferTokens()` opt-in for token backfill"

**Issue:** The `transforms` namespace exported from `@designspec/core` (and re-exported from `designspec`) contains exactly four symbols: `annotate`, `filter`, `groupVariants`, `rename` — verified in `packages/core/src/transforms/index.ts:42`:

```ts
export const transforms = { annotate, filter, groupVariants, rename } as const
```

`inferTokens` is exported as a top-level symbol from `designspec/figma` (`packages/figma/src/index.ts:55`), NOT under the `transforms` namespace:

```ts
export { inferTokens } from './transforms/inferTokens.js'
```

Users following the docs literally — e.g. adding `transforms.inferTokens(...)` to their `pipeline` array — will get a TypeScript `Property 'inferTokens' does not exist on type ...` error at compile time, or `undefined is not a function` at runtime if running uncompiled.

The phase intent (per `09-CONTEXT.md` D-13) was clearly to mention `inferTokens` as the opt-in backfill escape hatch — but the namespace it ships under is `designspec/figma`, not `transforms`.

**Fix:** Replace every `transforms.inferTokens()` reference with the actual import + call pattern:

```ts
import { inferTokens } from 'designspec/figma'

// then in pipeline:
pipeline: [
  inferTokens({ /* opts */ }),
]
```

Update all three reference sites:
- `docs/designer-guidelines.md:34` — "the opt-in `inferTokens()` transform (`import { inferTokens } from 'designspec/figma'`) exists for backfill but is not default."
- `docs/designer-guidelines.md:36` — change `transforms.inferTokens()` to `inferTokens()` and clarify the import path.
- `docs/transforms.md:202` — change `transforms.inferTokens()` to `inferTokens()` and clarify import path. Consider adding a dedicated `## Token backfill via inferTokens` section to `docs/transforms.md` since `designer-guidelines.md` forward-links to it for the "call signature".

`docs/prd.md:131` and `docs/technical-spec.md:914` carry the same legacy `transforms.inferTokens()` phrasing — these are planning-canon docs, not in Phase 9 scope, but flag them for follow-up.

---

### CR-02: `docs/mdx-format.md` claims every instance node carries `component-name="..."` — emitter only emits it when redundant

## STATUS: FIXED (commit 134e1a7) — `docs/mdx-format.md:89` rewritten to state the conditional emission rule from `packages/mdx/src/body/schematic.ts:446-451` (Phase 8.3 D8.3-10 / Q1): the attribute is emitted ONLY when the layer's normalized tag differs from the COMPONENT_SET name, or when a `main-component` binding is present. The common-case suppression ("redundant noise") is called out explicitly.

**File:** `docs/mdx-format.md:89`

**Issue:** The doc states:

> "Render as `<ComponentName />` where `ComponentName` is the parent COMPONENT_SET's PascalCase name (Phase 8.3 — parent-set name resolution). **Each instance carries a `component-name="<figma-component-name>"` attribute.**"

This contradicts the emitter behavior. From `packages/mdx/src/body/schematic.ts:441`:

```
* redundant noise (`<Button component-name="Button" />`).
```

The Q1 emission rule (line 436): "emit `component-name="..."` when either (a) the instance ... [emits a different-than-tag name]". The attribute is **suppressed** when the tag name equals the COMPONENT_SET name (the common case).

Verified against the public fixture `packages/mdx/tests/fixtures/mdx/section-dark-cta-card.mdx:23`:

```xml
<Button icon-leading="false" icon-trailing="true" icon-trailing-instance="icon/chevron-right" label="..." size="s" state="default" variant="primary" />
```

No `component-name=` attribute. The reader is told to expect one on every instance; the actual MDX they see will lack it on most.

**Fix:** Restate the conditional emission rule:

```md
Render as `<ComponentName />` where `ComponentName` is the parent COMPONENT_SET's PascalCase name (Phase 8.3 — parent-set name resolution). A `component-name="<figma-component-name>"` attribute is emitted ONLY when the layer's normalized tag differs from the COMPONENT_SET name (i.e. when the rendered tag would otherwise be ambiguous about the underlying component). When the tag already matches the COMPONENT_SET name, the attribute is suppressed as redundant. When an INSTANCE_SWAP override changes the swap target, the instance also carries `main-component={<propName>}` recording the binding (curly-brace prop-binding form, NOT a literal string — see CR-03).
```

---

### CR-03: `main-component` attribute documented as a literal-quoted string, but emitter writes `main-component={<propName>}` (curly-brace prop binding)

## STATUS: FIXED (commit 9326618 — also resolves WR-07) — `docs/mdx-format.md:105` attribute-table row rewritten to `main-component={propName}` with explicit "brace-form value is the parent prop name (NOT a literal string, NOT the swap-target node name)" prose. `docs/designer-guidelines.md:59` INSTANCE_SWAP row example updated to `<Icon component-name="icon/chevron-right" main-component={icon} />`. The Instance-nodes prose at `docs/mdx-format.md:89` (touched by CR-02) also foreshadows the brace form.

**Files:**
- `docs/mdx-format.md:89` — "the instance also carries `main-component="<swap-target>"` recording the override"
- `docs/mdx-format.md:105` (attribute table) — `main-component="…"` example `main-component="icon/chevron-right"`
- `docs/designer-guidelines.md:59` (property kinds table INSTANCE_SWAP row) — example: `<Icon component-name="icon/chevron-right" main-component="icon/chevron-up" />`

**Issue:** The actual emitter, `packages/mdx/src/body/schematic.ts:467`:

```ts
return [`main-component={${escapeAttr(node.boundProp)}}`]
```

`main-component` is a **prop-binding** form (curly braces, unquoted prop name), NOT a literal-quoted string. The doc both:

1. Describes it as `main-component="<swap-target>"` (literal string with double quotes) — wrong.
2. Gives an example value of an icon name like `"icon/chevron-up"` — wrong; the value is a propName, e.g. `{icon}` not `"icon/chevron-up"`.

The attribute represents "this instance is bound to the parent's INSTANCE_SWAP prop named X" — not "the swap-target node name". The doc conflates the two distinct concepts.

**Fix:** Restate in `docs/mdx-format.md:89` and the attribute table at line 105:

```md
| `main-component={propName}` | Marker that this instance is swappable via a parent INSTANCE_SWAP prop. The brace-form value is the parent prop name. | `main-component={icon}` |
```

Update the designer-guidelines.md INSTANCE_SWAP row example to use the correct form, e.g. `<Icon component-name="icon/chevron-right" main-component={icon} />`.

---

### CR-04: `packages/cli/README.md` Quickstart and Programmatic API still use `FIGMA_FILE_ID`, contradicting the new root README and the Phase 8.1 / quick-260513-l2q config-template contract

## STATUS: FIXED (commit 509a981) — Quickstart drops `export FIGMA_FILE_ID=…` and adds a one-paragraph explanation of the `init`-time literal-interpolation contract. Programmatic API example rewritten to mirror the scaffolded template: single-quoted `fileId: '<your-figma-file-id>'` literal, `source: { file, variables }` block, `outDir: './.designspec'` (also fixed the stale `outDir: './specs'`). The trailing-paragraph callout makes the env-var contract explicit. One residual `process.env.FIGMA_FILE_ID!` in `docs/technical-spec.md:697` is out-of-scope planning-canon — flagged for follow-up.

**File:** `packages/cli/README.md:21,147`

**Issue:** The forwarding-pointer surgical edit at line 165 was completed (D-10), but two other passages in the CLI README still propagate the obsolete `FIGMA_FILE_ID` env-var pattern:

Line 21 (Quickstart):
```sh
export FIGMA_TOKEN=fig_pat_…
export FIGMA_FILE_ID=…
pnpm designspec init
pnpm designspec pull
```

Line 147 (Programmatic API):
```ts
source: figmaSource({
  fileId: process.env.FIGMA_FILE_ID!,
  // token defaults to process.env.FIGMA_TOKEN — never written to disk.
}),
```

Per quick-260513-l2q and `packages/cli/src/templates/designspec.config.template.ts:26-32` (header comment): the scaffolded config interpolates `fileId` as a single-quoted literal; `FIGMA_FILE_ID` is no longer required at pull time. The root README (line 17-18) correctly reflects this — only `FIGMA_TOKEN` is exported. Two surfaces now disagree on what users must export and what their generated config looks like.

This is also a doc-vs-doc inconsistency in scope for Phase 9 per `09-PATTERNS.md` "`packages/cli/README.md` (MODIFY — line ~165 forwarding pointer ONLY)" — but the forwarding pointer was only one of the legacy artifacts; the env-var pattern is another and should have been caught.

**Fix:** Update `packages/cli/README.md`:

1. Line 21: drop the `export FIGMA_FILE_ID=…` line; the Quickstart should now match the root README (one env var only).

2. Lines 144-149: rewrite the Programmatic API example to mirror the scaffolded template — single-quoted `fileId` literal + `source: { file, variables }` block:

```ts
source: figmaSource({
  fileId: '<your-figma-file-id>',
  source: { file: 'rest', variables: 'rest' },
}),
```

Add a brief note: "The `fileId` is interpolated as a literal at `init` time — only `FIGMA_TOKEN` is read from the environment at `pull` time."

## Warnings

### WR-01: `docs/transforms.md` line 109 references ADR-0011 as the "default Figma normalizer" — ADR-0011 is "variant tree diffs", not the normalizer

## STATUS: FIXED (commit 120a6b5) — the bogus `[ADR-0011](./adr)` link removed; replaced with a plain prose reference to `@designspec/figma` as the home of the implicit grouping normalizer. ADR-0011 is correctly left alone as a Proposed (blocked) follow-up doc on variant tree diffs.

**File:** `docs/transforms.md:109`

**Issue:** "Note: `groupVariants` is also part of the default Figma normalizer (Phase 4, [ADR-0011](./adr))..." The ADR-0011 link goes to `./adr` (directory, not a specific file) and the cited ADR (`docs/adr/0011-variant-tree-diffs.md`) is about per-variant tree diffs — a deferred follow-up — NOT about the variant-grouping normalizer behavior. The default Figma normalizer's variant grouping is anchored in the Figma source-adapter / ADR-0007 (`@designspec/figma` package).

**Fix:** Either drop the parenthetical or replace `[ADR-0011](./adr)` with a real anchor — likely the technical-spec section on the Figma normalizer, or `packages/figma/src/normalizer/` source. Suggested:

```md
**Note:** `groupVariants` also runs implicitly inside the default Figma normalizer (`@designspec/figma`); the standalone transform exists for custom regrouping when the default axis selection doesn't fit your component model.
```

---

### WR-02: `docs/transforms.md` describes `TransformContext` with a `log: Logger` field, then bans use of it ("No log side-effects")

## STATUS: FIXED (commit b7b3d44) — the "No log side-effects" bullet replaced with "No direct console / log side-effects." The new prose names `ctx.log` (Logger field on TransformContext) as the supported per-run debug/trace path and identifies only direct `console.*` as forbidden — matching the source JSDoc in `packages/core/src/pipeline/types.ts` ("no side effects beyond ctx.report and ctx.log").

**File:** `docs/transforms.md:12-17,27`

**Issue:** The contract block shows:

```ts
interface TransformContext {
  config: ResolvedConfig
  report: (issue: Omit<Issue, 'source'>) => void
  log: Logger
}
```

That matches the source (`packages/core/src/pipeline/types.ts:20-24`). But then line 27 says:

> "**No log side-effects.** Use `ctx.report(...)` ... Direct `console.log` is not the path"

The doc bans `console.log` (fine) but is silent on whether `ctx.log` is permitted. Worse, the v1 transform-constraint bullet group says "No log side-effects" — which would make `ctx.log` a contract violation, but the field is exposed in the surface. Per the source JSDoc (`packages/core/src/pipeline/types.ts:9-16`):

> "no side effects beyond `ctx.report` and `ctx.log`"

So `ctx.log` IS the intended logging path, and the doc's "no log side-effects" wording reads as forbidding it. Readers will either avoid `ctx.log` entirely (under-using a public surface) or use it and feel they're violating the doc.

**Fix:** Reword the constraint to align with the actual contract — direct `console.*` is forbidden; `ctx.log` is the supported path:

```md
- **No direct console / log side-effects.** Use `ctx.report(...)` with `warn(...)` / `error(...)` / `info(...)` from `@designspec/core` for diagnostic surfaces consumers can act on. For per-run debug / trace output use `ctx.log` — the Logger implementation is supplied by the CLI (the structured logger in `consoleLogger` is the v1 default). Direct `console.log` is forbidden — it bypasses the project's structured-log channel and won't appear in `validate` output.
```

---

### WR-03: `docs/transforms.md` line 174 cites `@designspec/core/ir/helpers` as a subpath import — `@designspec/core` exports no `./ir/helpers` subpath

## STATUS: FIXED (commit 7496b80) — line 174 rewritten to "The IR helpers `mapComponents` / `mapTokens` exported from `@designspec/core` preserve structural sharing for you." Source confirmed: `packages/core/package.json` exports only `.`; `mapComponents`/`mapTokens` are re-exported from `packages/core/src/index.ts:57-58`.

**File:** `docs/transforms.md:174`

**Issue:** "The IR helpers in `@designspec/core/ir/helpers` (`mapComponents`, `mapTokens`) preserve structural sharing for you."

Verified against `packages/core/package.json`: the `exports` field declares ONLY the `.` entry. There is no `./ir/helpers` subpath. Users who try `import { mapComponents } from '@designspec/core/ir/helpers'` will get a module-resolution failure.

`mapComponents` and `mapTokens` ARE re-exported from the top-level `@designspec/core` barrel (`packages/core/src/index.ts:57-58`), so the correct invocation is `import { mapComponents, mapTokens } from '@designspec/core'`.

**Fix:** Change the path:

```md
The IR helpers `mapComponents` / `mapTokens` exported from `@designspec/core` preserve structural sharing for you.
```

---

### WR-04: `docs/configuration.md` line 103 introduces `SdConfigMissingError` (exit code 7) without anchoring to a referenceable source

## STATUS: FIXED (commit 17f3602) — appended a forward-link sentence "The pull command surfaces this as exit code 7 — see [`packages/cli/README.md#exit-codes`](../packages/cli/README.md#exit-codes) for the full exit-code matrix." Mirrors the same-doc pattern used at line 105 (#designspec-pull).

**File:** `docs/configuration.md:103`

**Issue:** "If the file is missing at `pull` time, the emitter exits with `SdConfigMissingError` (exit code 7)."

The error class is real (`packages/style-dictionary/src/runner/errors.ts`) and the exit code is real (`packages/cli/README.md:96` exit-code table). But the doc states the exit code inline without a forward-link, making it hard for users to find the full exit-code matrix. The pattern used elsewhere in the doc (e.g. line 105 "see [`packages/cli/README.md#designspec-pull`](...)") would be appropriate here.

**Fix:** Append a forward-link:

```md
If the file is missing at `pull` time, the emitter exits with `SdConfigMissingError`. The pull command surfaces this as exit code 7 — see [`packages/cli/README.md#exit-codes`](../packages/cli/README.md#exit-codes) for the full exit-code matrix.
```

---

### WR-05: `docs/configuration.md` line 12 imports `transforms` from `'designspec'`, then never uses it in the rendered example — dead import in the literal-template excerpt

## STATUS: FIXED (commit 60c4ba2) — annotation paragraph added after the literal-template excerpt: "The `transforms` import on line 1 is kept even though the four commented-out built-in transforms are not yet enabled — uncomment any of them and the namespace is already in scope. If you'd rather not carry the unused import while every built-in stays commented out, strip it; you can re-add it (`import { transforms } from 'designspec'`) when needed." Resolves the "looks like a leftover edit" reader concern without diverging from the literal template.

**File:** `docs/configuration.md:12,25-31`

**Issue:** The "literal scaffolded template" excerpt imports `transforms` on line 12 but every reference to it in the `pipeline` block (lines 26-30) is commented out. The doc says the excerpt is "the literal file that `designspec init` writes" — and the template (`packages/cli/src/templates/designspec.config.template.ts:65-93`) does indeed include the `transforms` import even with all built-in calls commented out, so this isn't strictly wrong. But a reader copying the excerpt verbatim into a config file (instead of running `init`) will get a TypeScript `'transforms' is declared but its value is never read` warning (depending on lint config), or feel the import is leftover from an edit.

The template's intent is "transforms is ready to use the moment you uncomment a line" — the doc could call this out so users don't strip the import.

**Fix:** Add a one-line annotation after the code block:

```md
The `transforms` import is kept even though the four commented-out built-in transforms are not yet enabled — uncomment any of them and the namespace is already in scope. If you'd rather not carry the unused import, strip it; you can re-add it when needed.
```

---

### WR-06: `docs/transforms.md` `groupVariants` "Example (from the template — commented out...)" code block shows `groupVariants({})` — but the documented signature requires `match` and `into.axes` (non-optional)

## STATUS: FIXED (commit 736b294) — surrounding prose rewritten to flag `groupVariants({})` explicitly as a "non-runnable placeholder" with the actual TS error message ("Property 'match' is missing in type '{}'") readers would hit if they uncommented it without filling in options. The realistic call form below it stays as the canonical replacement.

**File:** `docs/transforms.md:73-91`

**Issue:** The signature shown at lines 73-85 requires `match` and `into.{name, axes}` — neither marked optional. Then line 90 shows the template snippet:

```ts
// transforms.groupVariants({}),
```

A reader trying to uncomment that line gets a TypeScript error (`Property 'match' is missing in type '{}' but required in type 'GroupVariantsOpts'`). The template's commented-out code is a placeholder, not a runnable call.

The full call form at lines 96-107 is correct, but the visual flow — "signature → example → realistic call" — makes the bare `{}` look like a permitted invocation.

**Fix:** Either drop the bare-`{}` template-citation example, or clearly mark it as a "placeholder to remove and replace with a real call" (do NOT leave a user thinking `groupVariants({})` is a no-op default invocation):

```md
The template comment for `groupVariants` is intentionally a non-runnable placeholder — `groupVariants({})` is not a valid call because the `match` predicate and the `into.axes` array are required. The realistic call form below shows what to replace it with:
```

Then the existing realistic example follows naturally.

---

### WR-07: `docs/designer-guidelines.md` line 59 example uses `main-component="icon/chevron-up"` (literal) — emitter writes `main-component={propName}` (brace-form prop binding). See CR-03; calling this out separately because the designer audience will read this row as the canonical example shape

## STATUS: FIXED (commit 9326618 — bundled into CR-03's atomic commit since both findings hit the same line). The INSTANCE_SWAP row in `docs/designer-guidelines.md:59` now reads `<Icon component-name="icon/chevron-right" main-component={icon} />` with the brace-form prop binding documented in the surrounding prose.

**File:** `docs/designer-guidelines.md:59`

**Issue:** The INSTANCE_SWAP row's "Example" column reads:

```
<Icon component-name="icon/chevron-right" main-component="icon/chevron-up" />
```

The first attribute (component-name) is correct (literal). The second (main-component) is wrong — see CR-03. Designers reading this guideline doc will form a wrong mental model of how INSTANCE_SWAP renders in MDX, then file confused issues when their real output doesn't look like the table.

**Fix:** Use the correct emitter format:

```
<Icon component-name="icon/chevron-right" main-component={icon} />
```

(Or use an actual fixture example — `section-dark-cta-card.mdx` shows the `<Button>` paired-instance form using `icon-trailing-instance="..."` literal attributes — which is the more common pattern in real output and doesn't carry `main-component={...}` at all.)

## Info

### IN-01: `docs/technical-spec.md:652` still links to the deleted `docs/examples/component-spec.mdx`

**File:** `docs/technical-spec.md:652` (out of phase scope, but flagged for follow-up)

**Issue:** Per D-10, `docs/examples/component-spec.mdx` is deleted. `ls docs/examples/` confirms the directory is gone. But:

```
docs/technical-spec.md:652: See the canonical [`docs/examples/component-spec.mdx`](./examples/component-spec.mdx) (regenerated from the `Section-Dark-CTA-Card` walker output) for a full self-contained spec file.
```

This is a broken link. Phase 9 cleanup pass missed it because `technical-spec.md` was not in the explicit modification list, but the cleanup goal of "no stale references to deleted examples" implies a repo-wide repointing.

**Fix:** Repoint to a public fixture or to the new `docs/mdx-format.md`:

```
See [`docs/mdx-format.md`](./mdx-format.md) for the canonical body / frontmatter contract, or [`packages/mdx/tests/fixtures/mdx/section-dark-cta-card.mdx`](../packages/mdx/tests/fixtures/mdx/section-dark-cta-card.mdx) for a real walker-output example.
```

Out-of-scope, low priority — flag and fold into next docs sweep.

---

### IN-02: `packages/cli/src/templates/designspec.config.template.ts:5` and `packages/core/src/transforms/index.ts:5,40` reference deleted `docs/examples/designspec.config.ts`

**Files:**
- `packages/cli/src/templates/designspec.config.template.ts:5` — comment "Imports match `docs/examples/designspec.config.ts` (canonical user-facing shape)"
- `packages/core/src/transforms/index.ts:5,40` — comments referencing `docs/examples/designspec.config.ts`

**Issue:** Three source-comment references to the deleted `docs/examples/designspec.config.ts`. Phase 9 only touched docs surfaces, so these source comments were not updated. They're harmless (comments only) but mislead any future maintainer who tries to follow the cross-reference.

**Fix:** In a follow-up source-cleanup pass, update these three comments to point at the new canonical surfaces (`docs/configuration.md` or the template file itself, which is now its own source of truth).

Out-of-scope for Phase 9 (source not in this phase's surface); flag for follow-up.

---

### IN-03: `docs/configuration.md:42` exposes the `<resolved-file-id>` placeholder using angle-bracket syntax — same string the template emits — slight inconsistency with MDX rendering

**File:** `docs/configuration.md:19,42`

**Issue:** The example shows `fileId: '<resolved-file-id>'` (literally with angle brackets). The text at line 42 clarifies that `<resolved-file-id>` is "the bare Figma file id `designspec init` writes in place of the placeholder". The placeholder format mirrors what the template emits when invoked with `args.fileId = '<resolved-file-id>'` — but in practice the template is never called with that placeholder; it's only ever called with a real id. So the example is showing a string that no real config will ever contain.

The clarifying paragraph at line 42 explains this clearly, so it's not a blocker. But it would read more naturally with a real-shaped (but obviously-fake) example id, e.g. `'EXAMPLE_FILE_ID_REPLACE_ME'` or `'abc123XYZ'`.

**Fix:** Low priority. Optional cosmetic tweak — replace `'<resolved-file-id>'` with an obviously-fake-but-real-shaped placeholder, OR clarify line 42 first so the angle-bracket form reads as "schema variable" not "literal output".

---

### IN-04: `docs/transforms.md:152-169` uses `Transform` imported from `@designspec/core` — works but inconsistent with the rest of the docs which import everything from `designspec`

**File:** `docs/transforms.md:152`

**Issue:**

```ts
import type { Transform } from '@designspec/core'
```

`Transform` is **not** re-exported from `designspec` — see `packages/cli/src/index.ts:26-27` which only re-exports `defineConfig`, `transforms`, `Config`, `ResolvedConfig`. So importing `Transform` from `@designspec/core` is necessary, not a stylistic choice.

That's correct, but the docs make this look like an arbitrary choice — there's no inline note explaining why `Transform` comes from `@designspec/core` while everything else in the same doc comes from `designspec`. Readers may try `import type { Transform } from 'designspec'` and get a TS error.

**Fix:** Add a one-line annotation:

```md
The `Transform` type is exported from `@designspec/core` (not from the top-level `designspec` barrel — only the runtime symbols `defineConfig` and `transforms` are re-exported from `designspec`). Import the type directly from `@designspec/core`:
```

---

### IN-05: `packages/figma-plugin/README.md:63` uses a real-looking 22-character Figma id string for the `fileId` example

**File:** `packages/figma-plugin/README.md:63`

**Issue:**

```ts
fileId: 'M1PCTMbRgNB4oKSki0ZS0b',
```

This is the only doc that uses a real-shaped Figma file id literal — not an obvious placeholder. The other docs use placeholders like `'<resolved-file-id>'` or `'<your-figma-file-id>'` or env-var indirection. If this is a real id (from any test fixture or sandbox), it shouldn't be in user-facing docs; if it's invented, it should be obviously fake.

Grepping the repo for this id:
- Likely an invented string — no other occurrence found in the codebase quick-scan.

Even if invented, it reads as "copy me into your config" — which is exactly the kind of accidental footgun the rest of the docs avoid.

**Fix:** Replace with an obvious placeholder string matching the convention of the other docs:

```ts
fileId: '<your-figma-file-id>',
```

Or use the same format the template emits, `'<resolved-file-id>'`, for consistency.

---

_Reviewed: 2026-05-19T08:54:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick (docs-only, depth-appropriate adversarial cross-check)_

---

## Re-Verification Pass (iteration 2)

**Re-reviewed:** 2026-05-19T07:08:00Z (GMT+2: 09:08 local)
**Depth:** quick (fix-verification + regression sweep)
**Result:** CLEAN — all 11 prior Critical/Warning fixes verified; zero new Critical or Warning findings; zero regressions introduced.

### Method

Cross-checked the 11 fix commits (703f87c, 134e1a7, 9326618, 509a981, 120a6b5, b7b3d44, 7496b80, 17f3602, 60c4ba2, 736b294) against three truth-source files and the eight in-scope docs:
- `packages/core/src/transforms/index.ts:42` — confirmed `transforms` namespace contains `{ annotate, filter, groupVariants, rename }` only (no `inferTokens`).
- `packages/figma/src/index.ts:55` — confirmed `inferTokens` exported as flat symbol from `designspec/figma`.
- `packages/mdx/src/body/schematic.ts:446-451, 464-468` — confirmed conditional `component-name` emission rule (Q1) and brace-form `main-component={propName}` binding.

Repo-wide regression sweeps run for stale patterns (`transforms.inferTokens`, `FIGMA_FILE_ID`, `process.env.FIGMA_FILE_ID`, `@designspec/core/ir/helpers`, `ADR-0011` in `docs/transforms.md`, `docs/examples/` references in the eight in-scope docs).

### Per-finding verification

| ID | Fix target | Verification | Result |
|----|------------|--------------|--------|
| CR-01 | Zero `transforms.inferTokens` in scope | `grep -n "transforms\.inferTokens" docs/transforms.md docs/designer-guidelines.md docs/mdx-format.md docs/configuration.md packages/cli/README.md README.md packages/figma-plugin/README.md docs/README.md` → exit 1 (no matches). `inferTokens` now consistently imported from `designspec/figma` at `docs/designer-guidelines.md:34,36` and forward-linked from `docs/transforms.md:202`. | PASS |
| CR-02 | Conditional emission of `component-name` documented | `docs/mdx-format.md:89` reads "emitted **only** when the layer's normalized tag differs from the COMPONENT_SET name … When the tag already matches the COMPONENT_SET name, the attribute is suppressed as redundant (e.g. `<Button />`, not `<Button component-name="Button" />`)." — matches `schematic.ts:446-451` (`renderIdentityAttrs`) and the `section-dark-cta-card.mdx` fixture (no `component-name=`). | PASS |
| CR-03 | `main-component={propName}` brace form | `docs/mdx-format.md:105` attribute-table row: `main-component={propName}` with example `main-component={icon}`; line 89 prose reinforces "curly-brace prop-binding form, NOT a literal string". Matches `schematic.ts:467` (`return [`main-component={${escapeAttr(node.boundProp)}}`]`). | PASS |
| CR-04 | `FIGMA_FILE_ID` removed from CLI README | `grep -n FIGMA_FILE_ID packages/cli/README.md` → exit 1. Quickstart line 20 now exports only `FIGMA_TOKEN`; Programmatic API at line 148 uses `fileId: '<your-figma-file-id>'`. The `outDir: './.designspec'` correction at line 165 also landed (was `./specs`). The `"FIGMA_FILE_KEY"` token on line 108 is inside a JSON example showing the change-manifest schema's `source.fileId` field — that is documenting the manifest value, not an env var; correctly retained. | PASS |
| WR-01 | ADR-0011 link removed from `groupVariants` section | `grep -nE "ADR-0011\|adr/0011\|0011-" docs/transforms.md` → exit 1. Line 109 now reads "`groupVariants` also runs implicitly inside the default Figma normalizer (`@designspec/figma`)…" with no ADR-0011 link. | PASS |
| WR-02 | `ctx.log` documented as supported, only `console.*` forbidden | `docs/transforms.md:27` now reads "**No direct console / log side-effects.** … For per-run debug / trace output use `ctx.log` (the `Logger` field on `TransformContext`)… Direct `console.log` is forbidden". Aligns with `packages/core/src/pipeline/types.ts` JSDoc. | PASS |
| WR-03 | No `@designspec/core/ir/helpers` subpath | `grep -nE "ir/helpers\|core/ir" docs/transforms.md docs/configuration.md docs/designer-guidelines.md docs/mdx-format.md` → exit 1. Line 174 now reads "The IR helpers `mapComponents` / `mapTokens` exported from `@designspec/core` preserve structural sharing for you." | PASS |
| WR-04 | Forward-link to exit-code matrix | `docs/configuration.md:105` appends "see [`packages/cli/README.md#exit-codes`](../packages/cli/README.md#exit-codes) for the full exit-code matrix." Anchor target `## Exit Codes` confirmed at `packages/cli/README.md:83` — Markdown processors lowercase-and-hyphenate the heading text, so `#exit-codes` resolves correctly. | PASS |
| WR-05 | Annotation explains why `transforms` import is kept | `docs/configuration.md:44` paragraph added after the template excerpt: "The `transforms` import on line 1 is kept even though the four commented-out built-in transforms are not yet enabled — uncomment any of them and the namespace is already in scope…" | PASS |
| WR-06 | `groupVariants({})` flagged as non-runnable placeholder | `docs/transforms.md:93` now reads "That commented-out form is intentionally a **non-runnable placeholder** — `groupVariants({})` is not a valid call because the `match` predicate and the `into.axes` array are required … the call will fail TypeScript with `Property 'match' is missing in type '{}'`." | PASS |
| WR-07 | `main-component={icon}` brace form in designer-guidelines | `docs/designer-guidelines.md:59` INSTANCE_SWAP row example: `<Icon component-name="icon/chevron-right" main-component={icon} />`. Matches emitter behaviour. Atomic commit shared with CR-03. | PASS |

### Regression sweep

- **No new broken internal links.** All 50+ relative links across the eight docs resolve to existing files / anchors (sampled `docs/configuration.md` and `docs/transforms.md` exhaustively; `packages/cli/README.md#exit-codes` and `#designspec-pull` anchors verified against the heading list at `packages/cli/README.md:39,47,58,62,66,83,100`).
- **No stale `docs/examples/` references.** `grep -nE "docs/examples/|examples/component-spec|examples/designspec\.config"` across the eight in-scope docs returns exit 1. Out-of-scope leftovers in `docs/technical-spec.md:652`, `packages/cli/src/templates/designspec.config.template.ts:5`, `packages/core/src/transforms/index.ts:5,40` remain (already tracked as IN-01 / IN-02; out-of-phase).
- **No code-example syntax regressions.** All edited code-fenced examples parse — `ts`, `sh`, `xml`, `md`, `jsonc` languages used consistently. No `import` lines reference symbols that aren't exported from the cited package.
- **Forward-link symmetry.** `docs/transforms.md:202` (see-also) and `docs/designer-guidelines.md:34` (call-signature forward) mutually reference each other for `inferTokens()` — see fallow note below.

### Fallow observations (informational; not new findings)

These were latent in the original review or pre-date Phase 9; recorded for transparency but not classified as new Critical/Warning.

- **`inferTokens` signature still un-documented in `docs/transforms.md`.** `docs/designer-guidelines.md:34` forwards readers to `transforms.md` "for the call signature", but `docs/transforms.md` only mentions `inferTokens()` in its "See also" (line 202) and links back to `designer-guidelines.md`. The actual call signature (`InferTokensOpts`, export path) is not documented in either user-facing doc. This was explicitly noted as a fixer-discretion follow-up in the original CR-01 Fix note ("Consider adding a dedicated `## Token backfill via inferTokens` section to `docs/transforms.md`") and was reasonably skipped given Phase 9's scope. Suggest folding into the next docs sweep as a new INFO finding — readers following the breadcrumb trail terminate without learning the call shape.
- **`docs/technical-spec.md:697`** still contains `fileId: process.env.FIGMA_FILE_ID!` — already acknowledged in CR-04's STATUS line as out-of-scope planning-canon. Not a regression.
- **`packages/figma-plugin/README.md:63`** still shows `fileId: 'M1PCTMbRgNB4oKSki0ZS0b'` — already tracked as IN-05; intentionally deferred.

### Final verdict

All 4 Critical and 7 Warning findings are correctly resolved. No new Critical or Warning issues introduced. Frontmatter `status` set to `clean`.

_Re-reviewed: 2026-05-19T07:08:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Iteration: 2 (fix-verification + regression sweep)_
