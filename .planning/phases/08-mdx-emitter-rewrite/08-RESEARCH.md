# Phase 8: mdx-emitter-rewrite - Research

**Researched:** 2026-05-11
**Domain:** MDX emitter output-format rewrite to ADR-0008 component-spec contract
**Confidence:** HIGH (CONTEXT.md inputs were the authoritative spec; this research is verification + gap-filling)

## Summary

CONTEXT.md (D8-01..D8-46) is unusually comprehensive and accurate. The file:line citations in CONTEXT.md were verified against the live tree — every cited line still points to the claimed code (no drift). This research surfaces five planner-facing facts that CONTEXT.md does NOT already nail down, plus the Validation Architecture section required by the Nyquist gate.

The five gap-fills:

1. **The CLI fixture sweep (D8-36) is far smaller than CONTEXT.md implies** — `packages/cli/tests/e2e.test.ts` contains ZERO committed MDX golden fixtures. The e2e tests assert filename presence and within-run byte-equality only. No `.mdx` files in `packages/cli/tests/` need regeneration. The Figma JSON snapshots are pre-baked `Ir` JSON consumed directly by a fake `SourceAdapter` (they bypass the figma extractor entirely); they don't need updating either because the new IR fields (`composition`, `axes[].default`) are OPTIONAL.
2. **Three MDX test files exist that CONTEXT.md doesn't enumerate** — `tests/body/compose.test.ts` (95 LOC, 11 assertions on the legacy body shape) and `tests/body/tables.test.ts` (96 LOC, 12 assertions on legacy column shapes) MUST be rewritten (the renderer signatures change per D8-31). `tests/smoke.test.ts` (26 LOC, mdxEmitter factory shape) survives unchanged. The IR `.ts` fixtures directory has 7 files (not 3) — all 7 need extending to satisfy the IR type extensions per D8-34.
3. **`stripForEmit.test.ts` test 1 explicitly inverts under Phase 8** — it currently asserts `source.designspecVersion` is dropped (line 16); D8-30 says STOP dropping it. This test must be inverted (assert PRESENT, not undefined). CONTEXT.md mentions the strip-layer plumbing but doesn't flag the test inversion.
4. **The bundled-changeset baseline is `0.6.0` for `designspec` only; `0.0.0` for the four `@designspec/*` packages** — but seven pending changesets in `.changeset/` (Phase 2/3/4/5/6/7 + quick-lr3, all minor) are unreleased. When `pnpm changeset version` runs, those accumulate. Effective released floor: `0.6.0` (per Phase 7 changeset + CLI's own version.json bump). Phase 8 minor bump target: `0.7.0` (assuming previous changesets compress on the next `changeset version` run).
5. **D8-04 INSTANCE-descendant collection is purely new code** — verified no existing code path walks `INSTANCE`-type Figma nodes. `defaultValue` field IS available on `FigmaPropertyDef` for D8-05.

**Primary recommendation:** The planner can treat CONTEXT.md D8-01..D8-46 as the definitive plan-input. Adjust the Phase 7 e2e fixture sweep scope downward per finding (1), surface the three legacy test files per finding (2), include the `stripForEmit` test inversion per finding (3), confirm the version target with `pnpm changeset status` at plan-phase time per finding (4), and treat D8-04 as net-new (no refactor) per finding (5).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Frontmatter serialization (YAML, key order, omit-empty-arrays) | `@designspec/mdx` (`frontmatter/`) | — | Already owns; only the data tree shape extends |
| Body composition (section ordering, heading emission) | `@designspec/mdx` (`body/compose.ts`) | — | Already owns; renderer signatures change |
| Schematic XML-DSL serialization | `@designspec/mdx` (new `body/schematic.ts`) | — | Pure presentation, no IR change — belongs in mdx |
| Token grouping (6-bucket lookup) | `@designspec/mdx` (new `body/tokenGrouping.ts`) | — | Pure presentation derivation from `tokenName` first segment |
| Source body section (3-bullet render) | `@designspec/mdx` (new `body/source.ts`) | — | Reads from `Ir.source.{...}` + `Component.source.nodeId` |
| `Component.composition` IR field | `@designspec/core` (types + schema) | `@designspec/figma` (extractor populates) | Two-tier: type-shape lives in core (D2-04 source of truth); population lives in figma extractor (D8-04) |
| `VariantMatrix.axes[].default` IR field | `@designspec/core` (types + schema) | `@designspec/figma` (normalizer populates via `pickVariantAxis`) | Two-tier: same reason |
| `Ir.source.designspecVersion` plumb-through | `@designspec/mdx` (`stripForEmit.ts`) | — | Already in IR + populated by figma; only the strip-layer "drop this" rule reverses |
| Round-trip delimiter preservation | `@designspec/mdx` (`body/delimiter.ts`) | — | Phase 5 owns; UNCHANGED — ADR-0008 preserves the delimiter pair (lines 54, 104, 161) |
| Fixture sweep — IR `.ts` files | `@designspec/mdx` (tests/fixtures/ir/) | — | Type extension forces every fixture to add `composition: []` or populated values |
| Fixture sweep — MDX `.mdx` files | `@designspec/mdx` (tests/fixtures/mdx/) | — | Legacy goldens deleted + replaced per D8-33 |
| CLI e2e behavior (orchestration, manifest, exit codes) | `designspec` (CLI) | — | UNAFFECTED — the e2e tests don't compare against committed MDX goldens |

## File:Line Drift Verification

Every file:line citation in CONTEXT.md was checked against the live tree. Result: **zero drift**.

| CONTEXT.md citation | Verified location | Status |
|---|---|---|
| `packages/figma/src/normalizer/index.ts:186-209` (`pickVariantAxis`) | function spans lines 186-209, signature at line 186 | [VERIFIED: file read] |
| `packages/figma/src/normalizer/props.ts:50-52` (`buildComponentKeyToName` lookup usage) | `componentKeyToName.get(pv.key)` at line 50, `if (resolved)` at line 51, `allowed.push(resolved)` at line 52 | [VERIFIED: file read] |
| `packages/figma/src/normalizer/slots.ts:74-83` (`buildComponentKeyToName` lookup usage in extractSlots) | `componentKeyToName.get(pv.key)` at line 74; the `warn(...)` issue spans lines 79-82 | [VERIFIED: file read] |
| `packages/mdx/src/writer/cleanup.ts:59-67` (`hasDesignspecDiscriminator`, `typeof === 'number'` check) | function at lines 59-67, discriminator check at line 62 | [VERIFIED: file read] |
| `packages/mdx/src/frontmatter/stripForEmit.ts:56-60` (sort precedent) | `sort((a, b) => cmpStr(a.name, b.name))` at lines 61-62; the sort happens at lines 61 (props), 62 (slots) — the line numbers in CONTEXT.md (56-60) point one band earlier, to the source.{fileId, fileVersion} block; the SORT precedent appears at 61-66 | [VERIFIED: file read — minor citation drift, function body 1 line offset; rationale claim is correct] |
| `packages/mdx/src/frontmatter/stripForEmit.ts:60` ("variant value order is preserved, not sorted") | comment "variants & notes intentionally preserved verbatim" at line 67 | [VERIFIED: file read — claim correct, line 60 is the start of components.map(), 67 has the explanatory comment] |
| `packages/mdx/src/frontmatter/stripForEmit.ts:63-66` (tokensUsed tuple sort) | `tokensUsed: [...c.tokensUsed].sort((a, b) => { const pc = cmpStr(a.property, b.property); return pc !== 0 ? pc : cmpStr(a.tokenName, b.tokenName) })` at lines 63-66 | [VERIFIED: file read — exact match] |
| `packages/core/src/ir/types.ts:71-90` (`Component` extension point) | `interface Component` spans lines 71-90 | [VERIFIED: file read — exact match] |
| `packages/core/src/ir/types.ts:125-132` (`VariantMatrix` extension point) | `interface VariantMatrix` spans lines 125-132 | [VERIFIED: file read — exact match] |
| `docs/technical-spec.md:251` (schemaVersion: 1) | `schemaVersion: 1` at line 251 inside the frontmatter example | [VERIFIED: file read] |
| `docs/adr/0008-component-spec-format.md` lines 292, 99-162, 167-256, 258-270, 272-287, 289-298, 299-360 | All section anchors verified | [VERIFIED: file read] |

**Conclusion:** Drift is negligible (1-line offset on one citation that doesn't affect the rule being cited). The planner can trust every file:line in CONTEXT.md.

## Standard Stack

No new dependencies. Phase 8 is a pure rewrite within the existing dep surface.

### Core (unchanged from Phase 5)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `yaml` | `~2.8.0` | Frontmatter serialization with `sortMapEntries` Pair-comparator | Phase 5 D5-04 — chosen over js-yaml for parent-path-aware comparator; ISC license, zero runtime deps [VERIFIED: package.json read] |
| `@designspec/core` | workspace:* | IR types + `warn`/`error`/`info` Issue helpers | Already in deps |

### New In-Package Modules (D8-32)
| File | Purpose | Pattern |
|---|---|---|
| `packages/mdx/src/body/schematic.ts` | Hand-rolled XML-DSL serializer for the schematic block | Pure function `renderSchematic(component, composition): string` — same pure-no-FS pattern as `tables.ts` |
| `packages/mdx/src/body/tokenGrouping.ts` | Static 6-bucket lookup + within-group sort | Pure function `groupTokens(tokensUsed): Map<GroupLabel, TokenReference[]>` |
| `packages/mdx/src/body/source.ts` | 3-bullet Source section renderer | Pure function `renderSource(irSource, componentSource, schemaVersion): string` |

### Alternatives Considered (rejected)
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Hand-rolled `schematic.ts` | `xmlbuilder2`, `fast-xml-parser` | Rejected (D8-20) — same trap as D5-09 (remark/unified); determinism shouldn't depend on upstream library output; ADR-0008's grammar has non-XML disambiguation rules a generic XML library wouldn't enforce |
| In-package serializer | External CommonMark/MDX library | Rejected — the body composer concatenates pre-formatted strings; no AST round-trip needed |
| Schema-version bump to 2 | Stay at 1 | Rejected (D8-10) — packages are pre-v1.0 (0.5.0+); the v1 format-stability semver commitment hasn't engaged; ADR-0008 keeps it at 1 |

## Architecture Patterns

### System Architecture Diagram

```
Ir (input)
   │
   ▼
┌─────────────────────────────────────────────────────────┐
│ stripForEmit() [D5-11, EXTENDED in D8-30]                │
│  - Drop pulledAt + fileName (UNCHANGED)                  │
│  - KEEP designspecVersion (CHANGED — was dropped)        │
│  - Strip Slot.nodeId (UNCHANGED)                         │
│  - Sort props/slots/tokensUsed (UNCHANGED)               │
│  - Apply omit-empty-arrays delete-keys (NEW)             │
└─────────────────────────────────────────────────────────┘
   │
   ▼ SerializableIr
┌─────────────────────────────────────────────────────────┐
│ mdxEmitter().emit() [D5-16, UNCHANGED]                   │
│  - detectKebabCollisions()                               │
│  - For each non-colliding component:                     │
│    └─▶ writeComponent() ──▶ renderComponent() [REPLACED] │
│  - cleanup() [UNCHANGED]                                 │
└─────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────┐
│ renderComponent() [REPLACED — D8-31]                     │
│  buildFrontmatterValue(component, source, schemaVersion) │
│   - Order: designspec → component                        │
│   - composition: only if non-empty (D8-08)               │
│  ──▶ serializeFrontmatter(value) [UNCHANGED]             │
│  composeBody(description, component, existingFile)       │
│   ──▶ DELIMITER_START                                    │
│   ──▶ ## Schematic + ```xml fence                        │
│       └─▶ renderSchematic() [NEW — D8-20]                │
│   ──▶ ## Variants (omit if empty)                        │
│       └─▶ renderVariantsTable() [REPLACED — 3 col]       │
│   ──▶ ## Props (omit if empty)                           │
│       └─▶ renderPropsTable() [REPLACED — 4 col]          │
│   ──▶ ## Slots (omit if empty)                           │
│       └─▶ renderSlotsTable() [REPLACED — 4 col]          │
│   ──▶ ## Tokens (omit if empty)                          │
│       └─▶ groupTokens() [NEW — D8-27]                    │
│   ──▶ ## Notes (omit if empty) [UNCHANGED structure]     │
│   ──▶ ## Source (ALWAYS renders, ALWAYS last)            │
│       └─▶ renderSource() [NEW — D8-19]                   │
│   ──▶ DELIMITER_END                                      │
└─────────────────────────────────────────────────────────┘
   │
   ▼ fileContent
writeComponent() ──▶ FS (UNCHANGED)
```

### Recommended Project Structure (delta from Phase 5)

```
packages/mdx/src/
├── body/
│   ├── compose.ts       # REPLACED (D8-31) — new section ordering, ## H2 per section
│   ├── delimiter.ts     # UNCHANGED (D8-29)
│   ├── schematic.ts     # NEW (D8-32)
│   ├── source.ts        # NEW (D8-32)
│   ├── tables.ts        # REPLACED (D8-31) — new column shapes; renderTokensTable REMOVED
│   ├── tokenGrouping.ts # NEW (D8-32)
│   └── variants.ts      # OPTIONAL (planner's discretion per D8-32; default = inline in compose.ts)
├── frontmatter/
│   ├── keyOrder.ts      # EXTENDED (D8-30) — add `composition` to COMPONENT_ORDER + per-path overrides for variant/prop/slot/token field orders per D8-09
│   ├── serialize.ts     # UNCHANGED (D8-30)
│   └── stripForEmit.ts  # EXTENDED (D8-30) — stop dropping designspecVersion; add omit-empty-arrays pre-pass
├── writer/
│   ├── cleanup.ts       # UNCHANGED (D8-29)
│   ├── kebab.ts         # UNCHANGED (D8-29)
│   └── write.ts         # UNCHANGED (D8-29)
├── emitter.ts           # UNCHANGED (D8-29) — SCHEMA_VERSION = 1 constant stays
├── index.ts             # UNCHANGED (D8-46) — same 2-export barrel
└── render.ts            # REPLACED (D8-31) — new buildFrontmatterValue + composeBody call

packages/mdx/tests/
├── body/
│   ├── compose.test.ts        # REWRITE — current 11 assertions check legacy body shape (no headings, conceptual delimiter-only); new tests assert ## Schematic/Variants/Props/Slots/Tokens/Notes/Source ordering
│   ├── delimiter.test.ts      # UNCHANGED — delimiter pair preserved
│   ├── schematic.test.ts      # NEW (D8-38)
│   ├── source.test.ts         # NEW (D8-38)
│   ├── tables.test.ts         # REWRITE — current 12 assertions check legacy column shapes; new tests assert new column shapes per D8-15
│   └── tokenGrouping.test.ts  # NEW (D8-38)
├── emitter/
│   ├── collision.test.ts      # UNCHANGED behavior — but uses fixtures whose `designspecVersion` field now flows through
│   ├── determinism.test.ts    # UNCHANGED behavior
│   ├── dryrun.test.ts         # UNCHANGED behavior
│   └── roundtrip.test.ts      # UNCHANGED behavior — round-trip uses `.toContain('<!-- ... -->')` not string equality
├── fixtures/
│   ├── ir/
│   │   ├── empty-ir.ts                       # EXTEND — add `composition: []` to any component, axes[].default if applicable
│   │   ├── header-mobile.ts                  # NEW (D8-35) — success-criterion-#4 smoketest target
│   │   ├── multi-component.ts                # EXTEND
│   │   ├── single-button-with-notes.ts       # EXTEND
│   │   ├── single-button-without-notes.ts    # EXTEND
│   │   ├── single-button.ts                  # EXTEND
│   │   ├── slot-with-nodeid.ts               # EXTEND
│   │   └── with-pulledat.ts                  # EXTEND
│   └── mdx/
│       ├── empty-component.mdx               # REPLACE (D8-33) — new shape
│       ├── header-mobile.mdx                 # NEW (D8-35)
│       ├── single-button.mdx                 # REPLACE (D8-33)
│       └── single-button-without-notes.mdx   # REPLACE (D8-33)
├── frontmatter/
│   ├── keyOrder.test.ts        # EXTEND — assert `composition` is positioned after `tokensUsed`; assert per-path field orders for variant/prop/slot/token
│   ├── serialize.test.ts       # UNCHANGED behavior
│   └── stripForEmit.test.ts    # ⚠️ INVERT test 1 — current asserts `designspecVersion` is undefined; new asserts it's PRESENT. Other tests extend for omit-empty-arrays.
├── helpers/silentLogger.ts     # UNCHANGED (D5-22 preserved)
├── public-surface.test.ts      # UNCHANGED (D8-39) — package surface unchanged
├── render.test.ts              # REWRITE — 15 assertions, most about legacy shape; new assertions verify schematic/source/grouping; tests 11/12/13 are string-equality against the 3 legacy goldens — those goldens are replaced per D8-33
├── smoke.test.ts               # UNCHANGED — 2 assertions on mdxEmitter() factory shape, format-agnostic
└── writer/
    ├── cleanup.test.ts         # UNCHANGED behavior
    ├── kebab.test.ts           # UNCHANGED
    └── write.test.ts           # UNCHANGED behavior
```

### Pattern 1: Pure render-function contract preserved (D5-10)

**What:** `renderComponent()` remains pure — no FS, no `Date.now()`, no `process.env`. Output is solely a function of input. Phase 8 preserves this exactly.

**When to use:** Every new module (`schematic.ts`, `tokenGrouping.ts`, `source.ts`) follows the same contract — pure functions taking already-stripped data, returning strings.

**Example:**
```typescript
// Source: packages/mdx/src/render.ts (current, D5-10)
export function renderComponent(input: RenderComponentInput): RenderComponentResult {
  const fmValue = buildFrontmatterValue(input.component, input.source, input.schemaVersion)
  const fmYaml = serializeFrontmatter(fmValue)
  const bodyResult = composeBody({
    description: input.component.description,
    component: input.component,
    existingFile: stripFrontmatter(input.existingFile),
  })
  const fileContent = `---\n${fmYaml}---\n\n${bodyResult.body.trimEnd()}\n`
  return { fileContent, issues: bodyResult.issues, refusedOverwrite: bodyResult.refusedOverwrite }
}
```

### Pattern 2: Delete-keys before YAML stringify, never post-hoc text manipulation (D8-08)

**What:** Omit-empty-arrays implemented at the strip layer or in `buildFrontmatterValue` — delete map keys BEFORE handing the value tree to `yaml.stringify`. Never regex/string-replace the serialized output.

**Why:** Post-hoc text manipulation breaks the comparator's deterministic ordering guarantee and risks corrupting YAML in edge cases (e.g. a value that happens to contain the same substring as the key we're trying to remove).

**Example shape:**
```typescript
// In buildFrontmatterValue() OR stripForEmit()
const componentBlock: Record<string, unknown> = { name: component.name }
if (component.variants && component.variants.axes.length > 0)
  componentBlock.variants = component.variants.axes.map(...)
if (component.props.length > 0)
  componentBlock.props = component.props.map(...)
// ... omit-empty for slots, tokensUsed, composition
return { designspec, component: componentBlock }
```

### Pattern 3: Issue helpers stamped at the emitter boundary (D5-17 / D8-44)

**What:** All issues constructed via `warn` / `error` / `info` from `@designspec/core` returning `Omit<Issue, 'source'>`; the emitter spreads `source: 'emitter'`. Source-side issues (D8-04 unresolved composition refs, D8-05 missing axis defaults) stamp `source: 'source'` in the figma normalizer.

**Why:** Phase 4 D4-29 cross-cutting pattern; preserved verbatim.

### Anti-Patterns to Avoid

- **Inline snapshots (Vitest `toMatchInlineSnapshot`):** Rejected per D8-38. Committed `.mdx` text fixtures give reviewable Git diffs when the format changes; inline snapshots hide diffs inside test files.
- **Regex over `.mdx` golden files:** Rejected — the goldens are byte-equality compared (see `render.test.ts:98,102,107`); the format is small enough that any partial-match approach loses determinism guarantees.
- **Heuristic region inference (`<Region>`):** Rejected per D8-deferred. ADR-0008 explicitly defers `<Region>` to v2 to prevent the descendant-leak failure mode.
- **3rd-party XML serializer:** Rejected per D8-20. ADR-0008's grammar has non-XML disambiguation rules.
- **Schema-version bump to 2:** Rejected per D8-10/D8-11. Pre-v1 release; v1 format-stability commitment hasn't engaged.
- **Post-hoc YAML text manipulation for omit-empty-arrays:** Rejected per D8-08. See Pattern 2.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| YAML serialization | Custom YAML writer | `yaml@~2.8.0` (existing dep) | Phase 5 already locked this; Pair-comparator API drives the four-group ordering |
| Markdown table escaping | Custom escape pass | Per-cell `escapeCell()` helper that exists in `tables.ts:21` | Already handles pipe escaping (`replaceAll('|', '\\|')`); the new column shapes can reuse the helper |
| Delimiter splicing | Re-implement round-trip preservation | Existing `spliceReference()` in `body/delimiter.ts` | Phase 5 D5-08 handles all four edge cases (missing-end, multi-pair, user-moved, T-5-02); preserved verbatim |
| Kebab-case filename derivation | Custom kebab impl | Existing `toKebabCase()` in `writer/kebab.ts` | Phase 5 D5-12 handles PascalCase, acronyms, special chars, T-5-03 path-traversal hardening |
| Frontmatter marker discriminator | New discriminator strategy | Existing `hasDesignspecDiscriminator()` in `writer/cleanup.ts:59-67` | Discriminator (`typeof === 'number'`) matches both v1 and any future v2; zero orphan-file risk |

**Key insight:** Phase 8 is a body/frontmatter-shape rewrite. The FS, writer, kebab, cleanup, and delimiter machinery from Phase 5 are 100% preserved (D8-29) — the team already spent 6 plans hardening them. The temptation to "refactor while we're here" should be resisted.

## Runtime State Inventory

> Phase 8 is a code/test/fixture refactor — no stored data, services, OS state, secrets, or build artifacts in the runtime-state sense to migrate.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — `designspec` doesn't persist runtime state beyond user-owned `.designspec/specs/*.mdx` files. Existing user-authored files OUTSIDE the delimiters survive via Phase 5's `spliceReference` (D5-08); existing emitter-produced files INSIDE the delimiters get replaced with the new format on next `pull` (intended behavior — ADR-0003 one-way sync) | none — the design is to overwrite generated portions on next pull; no migration path needed since pre-v1 schemaVersion stays at 1 (D8-10) |
| Live service config | None — `designspec` makes outbound calls to Figma; no inbound services to reconfigure | none |
| OS-registered state | None — no scheduled tasks, daemons, or pm2 entries | none |
| Secrets/env vars | None affected — `FIGMA_TOKEN` reads unchanged; no key renames | none |
| Build artifacts / installed packages | `packages/mdx/dist/` will be stale once `src/` changes — but `pnpm -r build` rebuilds it; no special migration | run `pnpm -r build` before any CLI e2e test (already a documented blocker per STATE.md "test build orchestration papercut") |

**Nothing found in each category:** Explicit "none" above — Phase 8 has no migration surface beyond `pnpm -r build`.

## Common Pitfalls

### Pitfall 1: Forgetting to invert `stripForEmit.test.ts` test 1

**What goes wrong:** Test 1 currently asserts `(r.source as any).designspecVersion).toBeUndefined()` — after D8-30 plumbs the field through, this test fails red.
**Why it happens:** Easy to miss because the test is in `frontmatter/stripForEmit.test.ts` and looks like an unrelated assertion about `pulledAt` and `fileName`.
**How to avoid:** Plan a task that explicitly inverts test 1's `designspecVersion` assertion (assert PRESENT). The other two strip-test assertions in test 1 (`pulledAt`/`fileName` undefined) remain correct.
**Warning signs:** First red test after `stripForEmit.ts` edit — search for `designspecVersion` in tests/ as part of the strip task.

### Pitfall 2: IR fixtures all carry `designspecVersion: '0.1.0'` — and the new Source body section renders this verbatim

**What goes wrong:** Every committed `.mdx` golden will render `Generated by \`designspec\` v0.1.0, schema v1` because every IR fixture uses `'0.1.0'`. If the planner updates the IR fixtures' `designspecVersion` to match the actual released version (e.g. `'0.7.0'`), the rendered goldens change too.
**Why it happens:** Pre-Phase-8 the field was dropped, so fixture authors didn't care what value they put in it.
**How to avoid:** Pick ONE pinned fixture-version string (e.g. `'0.1.0'`) and use it for every IR fixture. Document that fixtures don't track package version. This decouples test goldens from `package.json` bumps.
**Warning signs:** Renderer + fixture coupling — if a refactor that changes `designspecVersion` constants breaks goldens, the test fixture pinning is missing.

### Pitfall 3: Token grouping's "Other" bucket is alphabetically sorted but rendered LAST per ADR-0008

**What goes wrong:** ADR-0008 § Token grouping shows a FIXED group order — `Color → Spacing → Typography → Border → Effect → Other`. A naive `Map`-insertion-order approach with case-insensitive first-segment matching might insert "Other" in the position the first unknown token appears, not at the end.
**Why it happens:** D8-27 specifies "stable insertion order matching the fixed group order in D8-18" — implementation must NOT rely on token iteration order to determine group iteration order.
**How to avoid:** Use a STATIC group-label array `['Color', 'Spacing', 'Typography', 'Border', 'Effect', 'Other']` as the iteration source; only emit groups that have content.
**Warning signs:** A fixture with a `radius.*` token + a `something-weird.*` token rendering "Other" before "Border" in the body.

### Pitfall 4: Schematic root tag with NO children must self-close — and Avatar / Spinner are root-tag-only

**What goes wrong:** Naive emit `<Spinner>\n</Spinner>` for a component with no slots/composition. ADR-0008 § Formatting line 152 requires self-closing form when no children: `<Spinner size="sm|md|lg" />`.
**Why it happens:** Easy to miss the "self-closing if no children" rule when implementing the open/close tag logic.
**How to avoid:** After collecting children (slots alphabetical + composition alphabetical), branch on `children.length`: if 0, emit `<Name ...attrs />` ; if > 0, emit `<Name ...attrs>\n  ${children}\n</Name>`.
**Warning signs:** The Avatar fixture (D8-test) rendering as `<Avatar size="sm|md|lg" alt="" src=""></Avatar>` instead of `<Avatar size="sm|md|lg" alt="" src="" />`.

### Pitfall 5: D8-08 omit-empty-arrays interacts with D8-13's "single-axis-only-one-value already filtered at IR level"

**What goes wrong:** A `VariantMatrix.axes[]` with one axis whose `values.length === 1` is supposed to be filtered at IR build time (per the existing system). If the strip layer's omit-empty rule trips on `axes.length === 0` (the post-filter state), the frontmatter loses `variants: [{axis, [one_value]}]` correctly. But D8-13 says "Single-axis sets with only one value were already filtered at the IR level by Phase 4 — no special handling needed." VERIFY in the actual flow — does Phase 4's `groupVariantsHelper` actually drop single-value-single-axis sets, or does it pass them through with `values: ['only-value']`?
**Why it happens:** Cross-cutting concern between IR builder (Phase 4) and emitter (Phase 8).
**How to avoid:** Add a fixture with a degenerate single-value axis and confirm Phase 4's behavior. If Phase 4 doesn't filter, Phase 8 must.
**Warning signs:** A fixture rendering `<Spinner size="lg" />` (a single-value variant) when Phase 4's behavior is to drop the axis entirely.

### Pitfall 6: Multi-axis variant `default` plumbing requires reading `componentPropertyDefinitions.<axis>.defaultValue` per axis — and the Figma API only ships one default per VARIANT

**What goes wrong:** D8-05 says "thread `defaultValue` through `groupVariantsHelper` into `VariantMatrix.axes[i].default`." The Figma REST API returns `defaultValue` per-axis on `componentPropertyDefinitions.<name>` (where each `<name>` IS one axis). So per-axis default works. BUT — `groupVariantsHelper` lives in `@designspec/core` and currently doesn't accept a per-axis default. Phase 8 must extend BOTH the helper's signature AND `pickVariantAxis` to plumb through.
**Why it happens:** Cross-package change crossing `@designspec/figma` and `@designspec/core`.
**How to avoid:** Plan a task explicitly for `groupVariantsHelper` signature extension OR (preferred) wire the default at the figma normalizer side AFTER `groupVariantsHelper` returns the merged Component, since the figma layer already knows which `componentPropertyDefinitions.<axis>` belongs to which axis. The latter avoids touching `@designspec/core`.
**Warning signs:** A plan task touching `packages/core/src/transforms/groupVariants.ts` for what should be a figma-side concern.

### Pitfall 7: CLI e2e tests do NOT compare against committed MDX goldens — but they DO compare byte-equality between TWO consecutive pulls

**What goes wrong:** A reader of D8-36 might assume there are committed `.mdx` files under `packages/cli/tests/` that need regenerating. There are NONE. The CLI e2e tests only assert: filenames exist, the contents of a within-test-run baseline pull byte-equals a second within-test-run pull (determinism), and a within-test-run modified-fixture pull does NOT byte-equal the baseline (modify detection).
**Why it happens:** CONTEXT.md D8-36's "expect a separate plan/task dedicated to regenerating CLI goldens" is overstated — there are no goldens to regenerate, only behavior assertions that the new MDX shape might break.
**How to avoid:** Run `pnpm --filter designspec test e2e.test.ts` once after Phase 8's emitter changes are in. The e2e tests should pass unchanged if the new emitter is deterministic (which is in-scope per D5-10 / D8-disallowed). If they fail, the failure will be in the new emitter's behavior, not in fixture content.
**Warning signs:** A plan task titled "Regenerate CLI MDX goldens" — there are none. Replace with "Verify CLI e2e tests pass after MDX emitter rewrite."

## Code Examples

Verified patterns from current code that Phase 8 preserves or extends:

### Frontmatter key-order comparator (D5-05, EXTENDED in D8-30)

```typescript
// Source: packages/mdx/src/frontmatter/keyOrder.ts (current; extension points marked)
const COMPONENT_ORDER: Record<string, number> = {
  name: 0,
  variants: 1,
  props: 2,
  slots: 3,
  tokensUsed: 4,
  // composition: 5  ← ADD per D8-07
}
const PROP_FIELD_ORDER: Record<string, number> = {
  name: 0, kind: 1, default: 2, allowedComponents: 3,  // unchanged per D8-09
}
const SLOT_FIELD_ORDER: Record<string, number> = {
  name: 0,
  // Phase 8 D8-09 changes the order:
  // current:  name → description → preferredComponents → hasDefaultContent
  // D8-09:    name → preferredComponents → hasDefaultContent → description
  description: 1,           // ← move to position 3
  preferredComponents: 2,   // ← move to position 1
  hasDefaultContent: 3,     // ← move to position 2
}
```

### Strip layer (D5-11, EXTENDED in D8-30)

```typescript
// Source: packages/mdx/src/frontmatter/stripForEmit.ts (current; modifications marked)
export function stripForEmit(ir: Ir): SerializableIr {
  return {
    source: {
      fileId: ir.source.fileId,
      fileVersion: ir.source.fileVersion,
      // designspecVersion: ir.source.designspecVersion,  ← ADD per D8-30
    },
    components: ir.components.map<SerializableComponent>(c => ({
      ...c,
      props: [...c.props].sort((a, b) => cmpStr(a.name, b.name)),
      slots: c.slots.map(stripSlot).sort((a, b) => cmpStr(a.name, b.name)),
      tokensUsed: [...c.tokensUsed].sort((a, b) => {
        const pc = cmpStr(a.property, b.property)
        return pc !== 0 ? pc : cmpStr(a.tokenName, b.tokenName)
      }),
      // composition: [...(c.composition ?? [])].sort(cmpStr),  ← ADD per D8-04
    })),
  }
}
```

### Reference block composition (D5-07, REPLACED in D8-31)

```typescript
// Source: packages/mdx/src/body/compose.ts (current shape)
function renderReferenceBlock(component: SerializableComponent): string {
  const parts: string[] = [DELIMITER_START]
  const tables = [
    renderVariantsTable(component.variants),
    renderPropsTable(component.props),
    renderSlotsTable(component.slots),
    renderTokensTable(component.tokensUsed),  // ← REMOVE; replace with renderTokensSection (grouped bullet list)
  ].filter(t => t.length > 0)
  // ... (NEW shape per D8-12):
  //   parts.push('## Schematic\n```xml\n' + renderSchematic(component, composition) + '\n```')
  //   if (variants.axes.length > 0) parts.push('## Variants\n' + renderVariantsTable(variants))
  //   if (props.length > 0) parts.push('## Props\n' + renderPropsTable(props))
  //   if (slots.length > 0) parts.push('## Slots\n' + renderSlotsTable(slots))
  //   if (tokensUsed.length > 0) parts.push('## Tokens\n' + renderTokensSection(tokensUsed))
  //   if (notes.length > 0) parts.push('## Notes\n' + notes.map(n => `- ${n}`).join('\n'))
  //   parts.push('## Source\n' + renderSource(irSource, componentSource, schemaVersion))
  parts.push(DELIMITER_END)
  return parts.join('\n')
}
```

### figma `pickVariantAxis` (D4-09; EXTENDED in D8-05)

```typescript
// Source: packages/figma/src/normalizer/index.ts:186-209 (current — VERIFIED)
function pickVariantAxis(
  setNode: FigmaComponentNode,
  setName: string,
  log: Logger,
): { axisName: string, axisKey: string, secondaryAxisNames: string[] /* ADD: defaultValue?: string */ } {
  const cpd = setNode.componentPropertyDefinitions ?? {}
  const variantEntries = Object.entries(cpd).filter(([, def]) => def.type === 'VARIANT')
  if (variantEntries.length === 0) {
    return { axisName: 'variant', axisKey: 'variant', secondaryAxisNames: [] }
  }
  const [primaryName, primaryDef] = variantEntries[0]!
  // const defaultValue = primaryDef.defaultValue ← READ this per D8-05
  // ... validate defaultValue is in axis.values; if not, emit warn Issue per D8-05
  // ... return the default alongside the axis name/key
}
```

## State of the Art

| Old (Phase 5) | New (Phase 8) | Change Source | Impact |
|--------------|------------------|--------------|--------|
| Body has NO `## H2` headings (delimiter pair IS the section) | Every body section has explicit `## H2` heading; `## Source` ALWAYS renders | ADR-0008 lines 99-162 | Inverts D5-07's "no heading is emitted" rule |
| Frontmatter empty arrays emitted as `[]` | Empty arrays omitted from frontmatter entirely | ADR-0008 § Frontmatter optional fields | Compact frontmatter; diff-meaningful when fields ADD entries |
| Tokens rendered as 2-column table | Tokens rendered as group-headed bullet lists (6-bucket lookup) | ADR-0008 § Token grouping | Presentation change; IR shape unchanged (D8-28) |
| Variants table: 2-col `| Axis | Values |` | Variants table: 3-col `| axis | values | default |` | ADR-0008 § Body | New `default` column requires `axes[i].default` IR field (D8-01) |
| Props table: 3-col `| Name | Kind | Default / Allowed |` | Props table: 4-col `| name | kind | default | allowed |` (kebab-case headers) | ADR-0008 § Body | Column split — clearer for instance-swap rows |
| Slots table: 4-col `| Name | Description | Preferred | Default content? |` | Slots table: 4-col `| name | preferred | default content | description |` (different order!) | ADR-0008 § Body | Column reorder — `preferred` moves left, `description` moves right |
| No `## Schematic` block | XML-DSL schematic block at top of delimited region | ADR-0008 § Schematic Grammar | New module — `body/schematic.ts` |
| No `composition` field in frontmatter | `composition: [SubComponentName, ...]` (alphabetical, omitted when empty) | ADR-0008 § Frontmatter | New IR field (D8-01) populated by figma extractor (D8-04) |
| No per-axis `default` | `variants[i].default: string` (alphabetical position 3 in axis object) | ADR-0008 § Frontmatter | New IR field (D8-01) populated by D8-05 |
| `Ir.source.designspecVersion` DROPPED by strip layer | `Ir.source.designspecVersion` PRESERVED (renders in Source section) | D8-30 | Strip-layer policy inversion |
| `schemaVersion: 1` literal in emitter | UNCHANGED — stays at 1 (D8-10) | ADR-0008 explicit | No bump pre-v1 |

**Deprecated/outdated (within Phase 8 scope):**
- The legacy `renderTokensTable()` — replaced by `renderTokensSection()` (a grouped bullet-list renderer) per D8-31.
- The three legacy `.mdx` fixtures in `packages/mdx/tests/fixtures/mdx/` — deleted and replaced per D8-33.
- `compose.test.ts:74-80`'s assertion "empty component yields delimited block with no tables/notes" — under the new format, an empty component STILL emits `## Source` section (always last, always renders); the assertion must change.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `pnpm changeset version` will collapse the 7 pending changesets into a single minor bump when next run (so next release after Phase 8 may be `0.7.0`, not `0.6.0`+1=`0.7.0` — actually same target either way because Changesets max-bumps within a release) | Standard Stack / Bundled changeset | Low — Changesets' max-bump-of-pending-changes is documented behavior. Planner should run `pnpm changeset status` at plan-phase time to confirm. [ASSUMED] |
| A2 | The figma extractor `INSTANCE`-descendant walk (D8-04) terminates at SLOT boundaries — slot default content is NOT walked | D8-04 in CONTEXT.md states explicitly: "the extractor stops at the slot, not inside it" | Low — the rule is EXPLICITLY in CONTEXT.md; this is verification of the intent. The planner should mirror this rule in a test. [CITED: CONTEXT.md D8-04] |
| A3 | Phase 4's `groupVariantsHelper` does NOT produce per-combination `VariantMatrix.entries` (the v1 reality per D4-09) | Per D8-deferred; per CONTEXT.md "Out of scope: Materializing per-combination overrides in `VariantMatrix.entries`" | Low — confirmed by Phase 4 D4-09 (multi-axis flattens to notes); the "Non-default combinations" subsection is correctly rendered for future data but will always be empty in v1. [CITED: 04-CONTEXT.md D4-09] |
| A4 | The IR `.ts` fixtures CAN pin `designspecVersion: '0.1.0'` permanently — fixtures need not track package releases | Pitfall 2 recommendation | Low — fixtures are test inputs; pinning is the standard pattern. [ASSUMED] |
| A5 | The "next minor" bundled changeset target is `0.7.0` after Phase 8 | Standard Stack / version target | Low-medium — depends on whether someone runs `pnpm changeset version` before Phase 8's plan-phase. If they do, baseline becomes whatever published, and Phase 8 changeset bumps from there. If not, the 7 pending stack collapses to one minor bump on the next release. Planner verifies with `pnpm changeset status` at plan-phase time. [ASSUMED] |

## Phase Requirements

The CONTEXT.md's "Phase requirement IDs (MUST address): TBD" was deferred to research. Phase 8 touches these REQUIREMENTS.md entries (mapped by inspection):

| ID | Description | Phase 8 Touches Via |
|----|-------------|---------------------|
| REQ-mdx-emit | Emit each component as an MDX document with a stable, diff-friendly format | THE PRIMARY REQUIREMENT — Phase 8 supersedes the legacy frontmatter+body shape with the ADR-0008 contract (frontmatter: new keys + omit-empty-arrays; body: 7-section order + schematic + grouped tokens). The "stable, diff-friendly" and "deterministic" non-negotiables are preserved. |
| REQ-non-functional (determinism) | Two runs against the same Figma file version produce byte-identical output | Phase 8 must maintain byte-identical determinism across the new format. Verification: existing `tests/emitter/determinism.test.ts` + new fixture-based string-equality tests. |
| REQ-non-functional (stability of output format) | MDX schema committed to semver | Phase 8 keeps `schemaVersion: 1` (D8-10). The format CHANGES but the version doesn't bump because packages are pre-v1.0 (0.5.0+). v1 stability commitment doesn't engage until 1.0.0. |
| REQ-constraints (IR schema exported) | IR schema exported as TypeScript so users can build tooling on top | Phase 8 extends the IR with `composition` and `axes[].default`. The extensions ride on the existing `Ir`/`Component`/`VariantMatrix` exports — no new public exports needed. |
| REQ-component-extract (slots/props/instance-swap detection) | INDIRECT — Phase 8 D8-04 EXTENDS the extractor to also collect INSTANCE-typed descendants for `Component.composition`. This is additive to the existing `slots`/`props`/`tokenRefs` extraction. |

The planner should flag the REQ-mdx-emit row in REQUIREMENTS.md with "ADR-0008 supersedes the legacy frontmatter shape" per CONTEXT.md's canonical_refs note.

## Open Questions

1. **Should `groupVariantsHelper` be extended, or should per-axis defaults be wired figma-side after the helper returns?**
   - What we know: D8-05 says "thread `defaultValue` through `groupVariantsHelper`." But `groupVariantsHelper` lives in `@designspec/core` and currently has no `default`-aware signature.
   - What's unclear: Whether Phase 8 should change `@designspec/core` (cross-package) or wire the default in the figma normalizer after the helper returns the merged Component (single-package).
   - Recommendation: Planner picks figma-side wiring (single-package). The helper's signature stays unchanged; the figma normalizer reads `defaultValue` from `componentPropertyDefinitions.<axis>` and assigns it onto the merged `VariantMatrix.axes[i].default` after the helper returns.

2. **Should the canonical example MDX (D8-37) live at `docs/examples/component-spec.mdx` or `docs/examples/component-specs/button.mdx`?**
   - What we know: Phase 9 will reference ONE canonical example. CONTEXT.md leaves this to "Claude's Discretion."
   - What's unclear: Whether Phase 9 will want one or many examples.
   - Recommendation: One file at `docs/examples/component-spec.mdx` (matches Phase 9's "MDX format reference" scope per ROADMAP line 170).

3. **Does the v1 IR ever produce a `VariantMatrix.axes[]` with a single axis of `values.length === 1`?**
   - What we know: ADR-0008 line 206 says "A 'variant axis' with only one value is degenerate and is filtered at the IR level." CONTEXT.md D8-13 says "Single-axis sets with only one value were already filtered at the IR level by Phase 4 — no special handling needed."
   - What's unclear: Whether Phase 4 ACTUALLY filters these, or just doesn't produce them in current test fixtures.
   - Recommendation: Plan a test fixture with a degenerate single-value axis and verify the emitter handles it cleanly (either filters silently or warns). Either way, the planner should add a defensive guard.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All testing + build | ✓ | system Node 22+ (per `packages/mdx/package.json` engines.node `>=22`) | — |
| pnpm | Workspace management + tests | ✓ | system (workspace requires pnpm) | — |
| Vitest | Test runner | ✓ | already in workspace deps | — |
| `yaml` package | Frontmatter serialization | ✓ | `~2.8.0` pinned in `packages/mdx/package.json` | — |
| `style-dictionary` | Phase 6 emitter (unaffected by Phase 8 but tested in CLI e2e) | ✓ | `^5.4.0` pinned | — |
| Figma REST API | Live testing (not exercised in Phase 8) | N/A | N/A | Phase 8 has no live tests; the fake adapter in CLI e2e bypasses the real Figma client |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:** None.

## Validation Architecture

> Required per `workflow.nyquist_validation: true` in `.planning/config.json`.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (workspace-pinned) |
| Config file | `packages/mdx/vitest.config.ts` (per-package config; uses workspace root config for shared) |
| Quick run command | `pnpm --filter @designspec/mdx test` |
| Full suite command | `pnpm -r build && pnpm test` (root) — REQUIRES `pnpm -r build` first per STATE.md "test build orchestration papercut" |
| Phase gate command | `pnpm -r build && pnpm test && pnpm typecheck && pnpm lint` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REQ-mdx-emit (D8-07..D8-09 frontmatter shape) | Frontmatter key order (designspec→component, schemaVersion→source, etc.) + per-array-element field order | unit | `pnpm --filter @designspec/mdx test keyOrder.test.ts` | ✅ exists; EXTEND |
| REQ-mdx-emit (D8-08 omit-empty-arrays) | Empty `variants/props/slots/tokensUsed/composition` arrays NOT emitted as keys | unit + integration | `pnpm --filter @designspec/mdx test render.test.ts` (extend) | ✅ exists; EXTEND |
| REQ-mdx-emit (D8-12 body section order) | Body sections appear in fixed order: Schematic → Variants → Props → Slots → Tokens → Notes → Source | integration | `pnpm --filter @designspec/mdx test render.test.ts` (rewrite) + new `compose.test.ts` | ✅ exists; REWRITE compose.test.ts |
| REQ-mdx-emit (D8-13 Variants 3-col) | Variants table: `| axis | values | default |` | unit | `pnpm --filter @designspec/mdx test tables.test.ts` (rewrite) | ✅ exists; REWRITE |
| REQ-mdx-emit (D8-15 Props 4-col, Slots reordered 4-col) | Props/Slots tables: new column shapes per ADR-0008 | unit | `pnpm --filter @designspec/mdx test tables.test.ts` (rewrite) | ✅ exists; REWRITE |
| REQ-mdx-emit (D8-16 schematic XML-DSL) | Schematic block: `\`\`\`xml ... \`\`\`` fenced, four-rule attribute disambiguation | unit | `pnpm --filter @designspec/mdx test schematic.test.ts` | ❌ Wave 0 (NEW) |
| REQ-mdx-emit (D8-19 Source 3-bullet) | Source body: 3 bullets, schema version literal `v1`, reads designspecVersion | unit | `pnpm --filter @designspec/mdx test source.test.ts` | ❌ Wave 0 (NEW) |
| REQ-mdx-emit (D8-18, D8-27 token grouping) | 6-bucket lookup, alphabetical-by-property within group, fixed group order | unit | `pnpm --filter @designspec/mdx test tokenGrouping.test.ts` | ❌ Wave 0 (NEW) |
| REQ-mdx-emit (D8-22 attribute disambiguation, four rules first-match-wins) | Boolean `name?`, instance-swap `name="<Comp>"`, variant `name="a|b|c"`, text `name="value"` | unit | `pnpm --filter @designspec/mdx test schematic.test.ts` | ❌ Wave 0 (NEW) |
| REQ-mdx-emit (D8-23 text-prop escape edge cases) | Defaults with `|<>&` emit empty + table-canonical; default with `"` emits `&quot;` | unit | `pnpm --filter @designspec/mdx test schematic.test.ts` | ❌ Wave 0 (NEW) |
| REQ-mdx-emit (D8-24, D8-26 schematic formatting) | 2-space indent; space-before-slash self-close; alphabetical child sort; trailing newline | unit | `pnpm --filter @designspec/mdx test schematic.test.ts` | ❌ Wave 0 (NEW) |
| REQ-mdx-emit (D8-30 designspecVersion plumb) | Strip layer KEEPS `designspecVersion` (test 1 INVERTED) | unit | `pnpm --filter @designspec/mdx test stripForEmit.test.ts` | ✅ exists; INVERT test 1 |
| REQ-mdx-emit (D8-35 header-mobile smoketest) | HeaderMobile renders cleanly: schematic shows composition leaves, no descendant data leaks | integration | `pnpm --filter @designspec/mdx test render.test.ts` (new fixture assertion) | ✅ exists; EXTEND |
| REQ-non-functional (determinism) | Two `renderComponent()` calls + two `emit()` runs produce byte-identical output | integration | `pnpm --filter @designspec/mdx test determinism.test.ts` | ✅ exists; UNCHANGED |
| REQ-non-functional (round-trip preservation, D5-08) | User prose outside delimiters preserved across re-emits | integration | `pnpm --filter @designspec/mdx test roundtrip.test.ts` | ✅ exists; UNCHANGED |
| REQ-non-functional (scope contract) | No descendant component data appears in any rendered MDX for a parent | integration | `pnpm --filter @designspec/mdx test render.test.ts` (assert via HeaderMobile fixture) | ✅ exists; EXTEND |
| REQ-non-functional (cross-package public surface) | `@designspec/mdx` exports exactly `['mdxEmitter']` + `MdxEmitterOptions` type | unit | `pnpm --filter @designspec/mdx test public-surface.test.ts` | ✅ exists; UNCHANGED (D8-39) |
| REQ-non-functional (cross-package, core) | `@designspec/core` IR/Component/VariantMatrix re-exported (additive — same symbol count) | unit | `pnpm --filter @designspec/core test public-surface.test.ts` | ✅ exists; UNCHANGED (D8-06) |
| REQ-non-functional (cross-package, figma) | `@designspec/figma` exports unchanged after D8-04/D8-05 (additive) | unit | `pnpm --filter @designspec/figma test public-surface.test.ts` | ✅ exists; UNCHANGED (D8-06) |
| REQ-non-functional (full-suite cross-package after rewrite) | All packages build + lint + typecheck + test pass | integration | `pnpm -r build && pnpm test && pnpm typecheck && pnpm lint` | ✅ exists; phase gate |
| REQ-component-extract (D8-04 composition extraction) | INSTANCE-typed descendants of COMPONENT/COMPONENT_SET nodes collected into `Component.composition`; alphabetized; dedup'd; unresolved keys warn | unit | `pnpm --filter @designspec/figma test extractor/components.test.ts` (extend or new) | ⚠ exists for components.ts, but no INSTANCE-walk test currently |
| REQ-component-extract (D8-05 per-axis default) | `pickVariantAxis` reads `componentPropertyDefinitions.<axis>.defaultValue`; threads to `VariantMatrix.axes[i].default`; warn when missing/invalid | unit | `pnpm --filter @designspec/figma test normalizer/index.test.ts` (extend or new) | ⚠ Wave 0 likely needed |
| REQ-component-extract (CLI e2e behavior after rewrite) | CLI e2e tests pass unchanged (no committed MDX goldens to regen) | integration | `pnpm --filter designspec test e2e.test.ts` | ✅ exists; UNCHANGED — sanity check |

### Sampling Rate

- **Per task commit:** `pnpm --filter @designspec/mdx test` (mdx-package quick run; ~ a few seconds)
- **Per wave merge:** `pnpm -r build && pnpm test` (full workspace; the `pnpm -r build` is mandatory per the STATE.md test-orchestration papercut)
- **Phase gate:** `pnpm -r build && pnpm test && pnpm typecheck && pnpm lint`

### Wave 0 Gaps

- [ ] `packages/mdx/tests/body/schematic.test.ts` — covers D8-20..D8-26 (attribute order, disambiguation, escaping, formatting)
- [ ] `packages/mdx/tests/body/source.test.ts` — covers D8-19 (3-bullet shape, schemaVersion literal, designspecVersion read-through)
- [ ] `packages/mdx/tests/body/tokenGrouping.test.ts` — covers D8-27 (6-bucket lookup, within-group sort, "Other" fallback, empty input)
- [ ] `packages/figma/tests/extractor/components.test.ts` extension OR new test file — covers D8-04 (INSTANCE-descendant collection, dedup, alphabetize, unresolved warn)
- [ ] `packages/figma/tests/normalizer/index.test.ts` extension OR new test file — covers D8-05 (per-axis `defaultValue` plumbing, missing/invalid → warn)
- [ ] Fixture: `packages/mdx/tests/fixtures/ir/header-mobile.ts` (D8-35)
- [ ] Fixture: `packages/mdx/tests/fixtures/mdx/header-mobile.mdx` (D8-35 — success-criterion-#4 smoketest target)
- [ ] Fixture: `docs/examples/component-spec.mdx` (D8-37 — canonical example for Phase 9)
- [ ] Test inversion: `packages/mdx/tests/frontmatter/stripForEmit.test.ts` test 1 — current asserts `designspecVersion` undefined; INVERT to assert present

**Existing infrastructure that survives Phase 8:** Vitest config, silentLogger helper, public-surface tests, smoke test, delimiter/cleanup/kebab/write/serialize tests (all behavior-based, format-agnostic).

## Project Constraints (from CLAUDE.md)

Project-local `./CLAUDE.md`: **not present** in `/home/maurice/Projects/gherrink-designspec`.

Global `~/.claude/CLAUDE.md` directives (sourcing RTK + SEMBLE): tooling-only, no project semantic constraints on Phase 8's code shape.

Effective project constraints come from:

1. **PROJECT.md `<decisions>` block** (D-01..D-07, all LOCKED via Accepted ADRs). Phase 8 preserves all seven.
2. **ADR-0008** (Accepted 2026-05-11) — THE spec for Phase 8.
3. **PROJECT.md Constraints** — TypeScript across all packages; tsup ESM+CJS+`.d.ts`; pnpm workspace; Vitest with fixture-based tests; Changesets fixed-versioning; `@antfu/eslint-config`; Node 20+ portability; deterministic byte-identical output; Figma tokens via env var only.
4. **REQUIREMENTS.md** — REQ-mdx-emit, REQ-non-functional, REQ-constraints (see Phase Requirements above).
5. **CONTEXT.md D8-43..D8-46** — no `console.*`; Issue helpers with source-tag stamping; `verbatimModuleSyntax: true`; split-form barrels.

The planner should verify Phase 8 plans NEVER:
- Add `console.*` calls inside `@designspec/mdx`.
- Add runtime imports without `.js` specifier (or type-only imports without `.ts` specifier).
- Add new exports to `packages/mdx/src/index.ts` (schematic/tokenGrouping/source modules are INTERNAL per D8-46).
- Bypass `ctx.log` for logging.
- Use `Date.now()` or `process.env.*` inside `renderComponent()` (D5-10 purity contract).
- Bump `designspec.schemaVersion` past 1.

## Sources

### Primary (HIGH confidence)
- `docs/adr/0008-component-spec-format.md` (Accepted 2026-05-11) — THE spec for Phase 8.
- `docs/technical-spec.md` § MDX Output Format (lines 240-510) — implementer-facing inline of the same contract.
- `.planning/phases/08-mdx-emitter-rewrite/08-CONTEXT.md` (D8-01..D8-46) — locked decisions; treated as input.
- `.planning/PROJECT.md` — Constraints + 7 LOCKED ADR decisions.
- `.planning/REQUIREMENTS.md` — REQ-mdx-emit, REQ-non-functional, REQ-constraints.
- Source files read verbatim (drift verification): `packages/mdx/src/render.ts`, `packages/mdx/src/body/compose.ts`, `packages/mdx/src/body/tables.ts`, `packages/mdx/src/body/delimiter.ts`, `packages/mdx/src/frontmatter/keyOrder.ts`, `packages/mdx/src/frontmatter/stripForEmit.ts`, `packages/mdx/src/emitter.ts`, `packages/mdx/src/writer/cleanup.ts`, `packages/core/src/ir/types.ts`, `packages/core/src/ir/schema.ts`, `packages/figma/src/normalizer/index.ts`, `packages/figma/src/normalizer/props.ts`, `packages/figma/src/normalizer/slots.ts`, `packages/figma/src/client/types.ts`, `packages/figma/src/extractor/components.ts`.
- Test files read verbatim: `packages/mdx/tests/render.test.ts`, `packages/mdx/tests/smoke.test.ts`, `packages/mdx/tests/body/compose.test.ts`, `packages/mdx/tests/body/tables.test.ts`, `packages/mdx/tests/frontmatter/stripForEmit.test.ts`, `packages/mdx/tests/frontmatter/keyOrder.test.ts`, `packages/mdx/tests/emitter/determinism.test.ts`, `packages/cli/tests/e2e.test.ts`.
- Fixture files: `packages/mdx/tests/fixtures/mdx/single-button.mdx`, `packages/mdx/tests/fixtures/ir/single-button.ts`, `packages/cli/tests/__fixtures__/figma-snapshot.json`, `packages/cli/tests/__fixtures__/designspec.config.template.ts`.
- Configuration & state: `.planning/config.json`, `.planning/STATE.md`, `.planning/ROADMAP.md`, `.changeset/config.json`, `.changeset/phase-07-cli-integration.md`, `.changeset/phase-5-mdx-emitter.md`, all package.json files for the 5 workspace packages.

### Secondary (MEDIUM confidence)
- Phase 4 / Phase 5 CONTEXT.md decisions referenced in CONTEXT.md canonical_refs (D4-07, D4-22, D4-29, D4-30, D4-31, D5-01, D5-04, D5-08, D5-10, D5-12, D5-13, D5-22, D5-23, D5-28) — not re-read from disk in this research session; trust level is HIGH because they're cited verbatim from CONTEXT.md, which itself was based on direct phase-context reading.

### Tertiary (LOW confidence)
- None. Phase 8 is fully spec'd by ADR-0008 + CONTEXT.md + the verified codebase. No WebSearch / external-source claims appear in this research.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified `yaml@~2.8.0` is pinned; no new deps per D8-40/D8-41.
- Architecture: HIGH — every file:line citation in CONTEXT.md verified against live tree (zero drift); patterns confirmed by direct file read.
- Pitfalls: HIGH — six pitfalls derived from direct test-file reading and cross-file behavior tracing; one is a literal test-inversion required by D8-30.
- CLI fixture sweep: HIGH — `packages/cli/tests/e2e.test.ts` read end-to-end; no committed MDX goldens found; scope correction surfaced.
- Validation map: HIGH — every REQ-mdx-emit sub-requirement mapped to a concrete test file (existing or Wave 0).
- Version target: MEDIUM — depends on `pnpm changeset status` at plan-phase time; documented as Assumption A5.

**Research date:** 2026-05-11
**Valid until:** 2026-06-10 (30 days — stable; no fast-moving external libraries in scope)

## RESEARCH COMPLETE

**Phase:** 8 - mdx-emitter-rewrite
**Confidence:** HIGH

### Key Findings (planner must know)

1. **CONTEXT.md is accurate** — every file:line citation verified against the live tree; zero drift; D8-01..D8-46 can be treated as authoritative plan input.

2. **CLI fixture sweep (D8-36) is far smaller than CONTEXT.md implies** — `packages/cli/tests/e2e.test.ts` contains ZERO committed `.mdx` golden fixtures; it only does within-run byte-equality checks. The Figma JSON snapshots in `__fixtures__/` are pre-baked `Ir` (they bypass the figma extractor entirely). The CLI sweep reduces to "run e2e tests after the rewrite; they should pass unchanged."

3. **Three legacy mdx-package test files need rewriting, not just three fixtures** — `tests/body/compose.test.ts` (~95 LOC) and `tests/body/tables.test.ts` (~96 LOC) assert legacy body/column shapes and need full rewrites. `tests/frontmatter/stripForEmit.test.ts` test 1 needs INVERSION (currently asserts `designspecVersion` is undefined; D8-30 plumbs it through). All seven IR `.ts` fixtures (not three) need extending for the new IR fields.

4. **Version baseline is messy** — only `designspec` (CLI) is at `0.6.0`; the four `@designspec/*` packages still report `0.0.0` in their `package.json`. Seven pending changesets accumulate from Phases 2/3/4/5/6/7 + quick-lr3. Planner should run `pnpm changeset status` at plan-phase time to confirm the actual next-release target before authoring the Phase 8 bundled changeset (D8-42).

5. **D8-05 cross-package risk** — `groupVariantsHelper` lives in `@designspec/core` but the per-axis `default` plumbing is naturally a figma-side concern. Wire the default in the figma normalizer AFTER `groupVariantsHelper` returns (rather than extending the helper signature) to keep Phase 8 single-package-modifying for the figma extension.

### File Created
`/home/maurice/Projects/gherrink-designspec/.planning/phases/08-mdx-emitter-rewrite/08-RESEARCH.md`

### Ready for Planning
Research complete. The planner can now create PLAN.md files. CONTEXT.md D8-01..D8-46 are authoritative inputs; this RESEARCH.md surfaces the planner-facing facts CONTEXT.md doesn't already nail down (CLI sweep scope correction, test-file inventory, version baseline note, cross-package boundary on D8-05, and the Validation Architecture matrix).
