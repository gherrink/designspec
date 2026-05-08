# Phase 5: MDX emitter - Context

**Gathered:** 2026-05-08 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

`@designspec/mdx` consumes the `Ir` produced by Phase 4's `figmaSource().pull()` (after the user-configured pipeline runs) and writes one MDX file per top-level component to `<componentsOutDir>/<kebab-name>.mdx`, in a stable diff-friendly shape, preserving any user-authored content outside the delimited generated region. Implements `Emitter` from `@designspec/core`.

In scope (Epic E — backlog stories E1-E5):
- **Frontmatter serializer** (`src/frontmatter/`) — YAML output with stable key ordering (four-group explicit order, alphabetical within nested maps, arrays sorted by `name` where applicable; variant value order preserved from Figma).
- **Body composer** (`src/body/`) — verbatim Figma description, then `## Reference` section delimited by `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->` containing variants/props/slots/tokens tables, then `## Notes` section (inside the delimited region) listing each `Component.notes` entry as a bullet — emitted only when `notes` non-empty.
- **Delimiter round-trip** — read existing file, regex-scan for the EXACT delimiter pair, replace only that span on regen; preserves user prose elsewhere; first-run emits the full template; malformed delimiters surface as `warn` Issues without overwriting.
- **File writer** (`src/writer/`) — kebab-case filename derivation; cleanup of removed components via frontmatter-marker discriminator; honor `dryRun: true` (no FS writes/deletes; still populate `EmitResult.written`/`removed`).
- **`mdxEmitter(opts)` factory** — exports `Emitter`; composes frontmatter + body + writer; `emit(ir, ctx)` returns `Promise<EmitResult>`.
- **Determinism enforcement** — pure `renderComponent()` boundary; `source.pulledAt` stripped, `Slot.nodeId` never serialized, no timestamps, byte-identical output across runs against same IR.
- **Test fixtures** (`tests/fixtures/{ir,mdx}/`) — TS IR fixtures (per D2-26) + committed expected MDX text files for snapshot diffing; round-trip preservation test, determinism test, cleanup test, dryRun test, public-surface drift test.

Out of scope for this phase:
- The CLI (`designspec init`, `pull`, `validate`) — Phase 7 wires `mdxEmitter()` into `pull` flow.
- Style Dictionary integration — Phase 6 ships `@designspec/style-dictionary`.
- The change manifest writer (`.designspec/last-pull.json`) — Phase 7 owns the manifest; the emitter's `EmitResult.{written,removed,issues}` is the contract Phase 7 consumes.
- `validate`-side hygiene reporting — Phase 7's `validate` command consumes the IR + Issues directly; the MDX emitter does not run during `validate`.
- MDX runtime features (JSX in body, `@mdx-js/mdx` parsing) — D-04 explicitly: files are MDX-shaped, not MDX-required.
- Per-variant MDX files — one MDX file per top-level component, NOT per variant (success criterion #1).
- A drift-detection layer for locally-edited generated content — V2-drift-detection per REQUIREMENTS.md.
- Multi-emitter coordination (e.g. atomic write-and-swap across emitters) — V2-atomic-write-swap; v1 writes directly per technical-spec Resolved Q#4.
</domain>

<decisions>
## Implementation Decisions

### Internal directory layout & public surface (E1, E2, E3, E5 + technical-spec lines 447-453)

- **D5-01:** Adopt the layout sketched in `docs/technical-spec.md:447-453`:
  ```
  packages/mdx/src/
  ├── frontmatter/
  │   ├── serialize.ts    # YAML stringify with sortMapEntries comparator (D5-04)
  │   ├── keyOrder.ts     # the four-group explicit-order rule (D5-05)
  │   └── stripForEmit.ts # prune Slot.nodeId + source.pulledAt + non-emitted source.* (D5-09)
  ├── body/
  │   ├── compose.ts      # description + reference + notes (D5-07)
  │   ├── delimiter.ts    # regex-scan + slice + round-trip preservation (D5-06)
  │   └── tables.ts       # variants/props/slots/tokens table renderers (D5-07)
  ├── writer/
  │   ├── kebab.ts        # in-package PascalCase/camelCase → kebab-case (D5-12)
  │   ├── write.ts        # FS read/write/delete + dryRun handling (D5-11, D5-13)
  │   └── cleanup.ts      # frontmatter-marker discriminator + glob (D5-13)
  ├── render.ts           # pure renderComponent() boundary (D5-08)
  ├── emitter.ts          # mdxEmitter() factory composing the three (D5-14)
  └── index.ts            # public surface barrel
  ```
- **D5-02:** `src/index.ts` exports flat (per Phase 2 D2-21 + Phase 4 D4-07 split-form precedent):
  ```ts
  // Emitter — runtime
  export { mdxEmitter } from './emitter.js'
  // Emitter — types
  export type { MdxEmitterOptions } from './emitter.ts'
  ```
  No `MdxEmitterOptions.frontmatter` namespace, no `mdxEmitter.options` static. Two symbols total. Public-surface drift test (D5-23) asserts exactly `['mdxEmitter']` runtime + `['MdxEmitterOptions']` type-only.
- **D5-03:** Delete the placeholder `__designspec_mdx_placeholder = 'phase-1-scaffold'` from `packages/mdx/src/index.ts` and replace `tests/smoke.test.ts` with a real test that asserts `mdxEmitter({ outDir: '/tmp/test' })` returns an `Emitter`-shaped object (`{ name: 'mdx', emit: function }`).

### YAML serialization library — `yaml` (eemeli/yaml) v2 pinned `~2.8.0`

- **D5-04:** Add `yaml: ~2.8.0` to `packages/mdx/package.json` `dependencies`. ISC license (MIT-compatible per ADR-0006). Zero runtime deps. **Reject `js-yaml`** — its `sortKeys` comparator only receives the two key strings (no parent-path context, nodeca/js-yaml#455 open since 2017), insufficient for the nested four-group-then-alphabetical rule. **Reject hand-rolled emitter** — YAML escaping correctness (Unicode keys, `:` inside strings, leading `!`, `null`/`true`/`yes` ambiguity, multi-line `description` strings) is a maintenance trap for a v1 emitter.
- **D5-05:** `serializeFrontmatter(value)` in `src/frontmatter/serialize.ts` calls `yaml.stringify(value, { sortMapEntries: keyOrderComparator, lineWidth: 0, defaultStringType: 'PLAIN', defaultKeyType: 'PLAIN', directives: false, nullStr: 'null' })`. The comparator receives full `Pair` nodes from `yaml` — at the top level it implements the explicit four-group order (`designspec.schemaVersion → designspec.source → component.{name,variants,props,slots,tokensUsed}`); at nested levels it falls back to alphabetical by key string. Order is enforced via the comparator, NOT by pre-mutating the input object (which JS does not reliably preserve for numeric-keyed properties under `JSON.stringify` round-trips).
- **D5-06:** Pin `yaml` to `~2.8.0` (patch-only updates within 2.8.x). Lock determinism with the option set above AND a determinism test (D5-24) that asserts byte-identical output across two `renderComponent()` calls. CI catches any patch-release drift before it ships.

### MDX body composition + delimiter round-trip — hand-rolled regex slice

- **D5-07:** `composeBody({ description, reference, existingFile? })` in `src/body/compose.ts` returns the full body string:
  1. The verbatim Figma description (passed through unchanged from `Component.description`; if absent, omit this section entirely — no placeholder text).
  2. The `## Reference` section, opening with the start delimiter `<!-- designspec:reference:start -->`, followed by variants/props/slots/tokens tables (each rendered only when the corresponding IR field is non-empty — empty tables are omitted entirely, not rendered as a stub), followed by the `## Notes` subsection (rendered only when `Component.notes.length > 0`, each note as a Markdown bullet `- `), closing with the end delimiter `<!-- designspec:reference:end -->`.
- **D5-08:** Round-trip strategy in `src/body/delimiter.ts`:
  - **First run** (no existing file): emit the full body template (frontmatter + description + delimited reference).
  - **Re-run with existing file**: read the file, regex-scan for the delimiter pair `/<!-- designspec:reference:start -->[\s\S]*?<!-- designspec:reference:end -->/` (greedy on the body content but minimally anchored on the marker pair), replace only that span with the freshly-rendered reference block. Preserve EVERYTHING outside the markers verbatim — frontmatter is rewritten, but body content above the start marker and below the end marker is kept byte-identical.
  - **Edge case 1 (missing end delimiter)**: emit `warn` Issue with `location: { componentName }`, message `"reference end-delimiter missing in <kebab>.mdx; refusing to overwrite to preserve user content"`, do NOT write the file, surface via `EmitResult.issues`. The component appears in `EmitResult.issues` but NOT in `EmitResult.written`.
  - **Edge case 2 (multiple start delimiters or multiple end delimiters)**: match first-start through last-end (greedy span on the OUTERMOST pair). Emit `warn` Issue with message `"multiple reference delimiters found in <kebab>.mdx; collapsing to outermost pair"`. Write proceeds.
  - **Edge case 3 (user moved markers)**: respect the new position — the regex finds the markers wherever they are; the reference block regenerates in-place. No warning; this is a supported user pattern.
  - **Edge case 4 (Figma description contains literal `<!-- designspec:reference:start -->`)**: detect during `composeBody` — if the verbatim description contains either delimiter literal, emit `warn` Issue (`location: { componentName }`, message `"component description contains reserved delimiter; rendering may misparse on re-run"`) and proceed with rendering. Defensive — unlikely in practice, but cheap to flag.
- **D5-09:** **Reject `remark`/`remark-mdx`/`unified` AST round-trip.** Pulls in ~5MB of dependencies, makes determinism contract dependent on upstream serialization choices (which have historically had non-stable output across `unified` minor versions). D-04 explicitly: "files are MDX-shaped, not MDX-required" — plain-text scanning works because the delimiter shape was chosen for it.

### Determinism enforcement — pure render-function boundary

- **D5-10:** `renderComponent(component, source, schemaVersion): { frontmatter: string, body: string }` in `src/render.ts` is the deterministic boundary. Pure function, zero FS access, zero `Date.now()`/`crypto.randomUUID()`, zero environment reads. Inside the `mdxEmitter().emit(ir, ctx)` factory:
  1. Strip `Ir.source` to the per-component shape (D5-11): drop `pulledAt`, `fileName`, `designspecVersion`. Carry `fileId`, `fileVersion` per `docs/technical-spec.md:249-253`.
  2. Iterate `ir.components` in alphabetical order by `Component.name` (so `EmitResult.written` is deterministic in path order).
  3. Per component, build a `SerializableComponent` view:
     - **Strip `Slot.nodeId`** (per `packages/core/src/ir/types.ts:108-115` invariant + 02-CONTEXT D2-23).
     - **Sort `Component.props` by `name`** (lexicographic, ASCII).
     - **Sort `Component.slots` by `name`** (lexicographic, ASCII).
     - **Sort `Component.tokensUsed` by `(property, tokenName)`** (lexicographic, ASCII; tuple compare).
     - **Preserve `VariantMatrix.axes[].values`** in original Figma order (do NOT sort — variant value order preserved from Figma per `docs/technical-spec.md:300`).
     - **Preserve `Component.notes`** in original order (transform-author-controlled order is meaningful — user via `transforms.annotate()` decides ordering).
  4. Pass the SerializableComponent into `serializeFrontmatter` (D5-05) + `composeBody` (D5-07).
- **D5-11:** `stripForEmit(ir): SerializableIr` is a single pre-pass at the top of `emit()`. Returns a typed view (TS structural type, not a class). Keeps `renderComponent()` purely a function of pre-stripped data — no conditional stripping logic inside the renderer. Unit-tested independently in `tests/render.test.ts`.

### File writer / kebab-case derivation / cleanup / dryRun

- **D5-12:** **Kebab-case filename derivation** in `src/writer/kebab.ts`. Zero new dep. Algorithm:
  - Insert hyphens before uppercase letters that follow a lowercase letter (PascalCase → `Page-Header`).
  - Insert hyphens before uppercase letters that precede a lowercase letter and follow an uppercase letter (acronym handling: `IconStar` → `Icon-Star`, `HTMLParser` → `HTML-Parser`).
  - Lowercase the entire string.
  - Replace any non-`[a-z0-9-]` character with `-`, then collapse repeated hyphens, then trim leading/trailing hyphens.
  - Examples: `Button` → `button`, `PageHeader` → `page-header`, `IconStar` → `icon-star`, `HTMLParser` → `html-parser`, `Btn 2.0` → `btn-2-0`.
  - Edge case: collision (two components in the IR derive to the same kebab) — emit `error` Issue (`location: { componentName }`, message `"component '<name>' kebab-collides with '<other>'; rename to disambiguate"`), skip both files, do NOT include in `EmitResult.written`. Surface via `EmitResult.issues`. (Real-world: rare; the `transforms.rename` config covers this case for users who hit it.)
- **D5-13:** **Cleanup (Epic E4)** in `src/writer/cleanup.ts`:
  - `fs.readdir(<outDir>)` (NOT a glob library; one directory, sufficient with `node:path` + `node:fs/promises`).
  - For each `.mdx` file: read first ~512 bytes, parse the leading frontmatter block (between `---\n` and `---\n` lines).
  - **Discriminator**: `designspec.schemaVersion` key present → file produced by this emitter.
  - For each emitter-produced file: derive its `Component.name` from the YAML (read `component.name`); if that name is NOT in the current IR's components, DELETE the file and add the absolute path to `EmitResult.removed`.
  - Files WITHOUT the discriminator: leave untouched (protects user-parked `.mdx` files).
  - Failure to parse a file's frontmatter: leave untouched, emit `info` Issue (`message: "skipping malformed mdx in outDir: <relative-path>"`).
- **D5-14:** **`dryRun: true` semantics** (per `packages/core/src/interfaces/emitter.ts:11-17`): skip ALL `fs.writeFile` and `fs.unlink` calls, but still populate `EmitResult.written` (planned absolute paths) and `EmitResult.removed` (planned absolute deletion paths). Issues are still emitted. Cleanup detection still runs — it just doesn't actually delete. The CLI's `--dry-run` flag flows through unchanged.
- **D5-15:** `EmitContext.outDir` is documented absolute (per `packages/core/src/interfaces/emitter.ts:14`). The writer does NOT call `path.resolve(outDir)` — trust the contract. Phase 7's CLI is responsible for resolving from the user config.

### `mdxEmitter()` factory + public API

- **D5-16:** `mdxEmitter(opts: MdxEmitterOptions): Emitter` factory at `packages/mdx/src/emitter.ts`:
  ```ts
  export interface MdxEmitterOptions {
    /**
     * Output directory for component MDX files. Resolved by the CLI from the user config
     * before being passed to emit() via EmitContext.outDir; this option is currently
     * documentation-only — Emitter.emit() reads outDir from ctx, not opts.
     *
     * Reserved for future per-emitter configuration (e.g. filename casing override,
     * frontmatter schema flag, table-style switch). Empty for v1.
     */
  }

  export function mdxEmitter(_opts: MdxEmitterOptions = {}): Emitter {
    return {
      name: 'mdx',
      async emit(ir, ctx) {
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
  - **`MdxEmitterOptions` is empty for v1** — the technical-spec example at `docs/technical-spec.md:341-343` shows `mdxEmitter({ outDir: 'specs/components' })` but `outDir` actually flows through `EmitContext.outDir`, NOT the factory options. The factory keeps the options shape so v1.x can add per-emitter config additively without breaking the API; v1 documents the empty shape and the CLI-resolves-outDir contract.
  - `name: 'mdx'` is the documented stable string — used by Phase 7's `EmitResult` aggregation and the change manifest's per-emitter accounting.

### Issue / Logger conventions (cross-cutting — confirms Phase 2/3/4 patterns)

- **D5-17:** All Issues constructed via `warn`/`error`/`info` helpers from `@designspec/core` (which return `Omit<Issue, 'source'>`). The mdx emitter wraps each with `source: 'emitter'` before adding to `EmitResult.issues`. Concretely: emit `warn(message, location).withSource('emitter')` — or whichever helper Phase 2 actually shipped (see `packages/core/src/interfaces/issue.ts`); the planner verifies the exact wrapping API.
- **D5-18:** NO `console.*` anywhere in `@designspec/mdx` (per Phase 2 D2-13). All runtime logging routes through `ctx.log` (the `Logger` from `EmitContext`). Test setup uses `silentLogger` (D5-22 helper).

### Test fixture strategy

- **D5-19:** **TS IR fixtures** under `packages/mdx/tests/fixtures/ir/`:
  - `single-button.ts` — copy from `packages/core/tests/fixtures/single-button.ts` (NOT cross-package import — copy because cross-package test-internal imports break package encapsulation per D2-26).
  - `single-button-with-notes.ts` — variant of `single-button.ts` with `notes: ['First note', 'Second note']` (asserts E2 `## Notes` section renders).
  - `single-button-without-notes.ts` — variant with `notes: []` (asserts `## Notes` section is omitted).
  - `multi-component.ts` — two components for cleanup-test scenarios (added/removed across runs).
  - `slot-with-nodeid.ts` — one component with `slots: [{ nodeId: 'figma:123' }]` (asserts D5-10 nodeId stripping).
  - `with-pulledat.ts` — full Ir with `source.pulledAt: '2026-05-08T...'` (asserts D5-11 stripping).
  - `empty-ir.ts` — `tokens: [], components: []` (asserts emit returns `{ written: [], removed: [], issues: [] }`).
- **D5-20:** **Expected MDX text fixtures** under `packages/mdx/tests/fixtures/mdx/` — committed `.mdx` files that snapshot tests `fs.readFileSync` and compare to `renderComponent()` output. NOT inline template literals, NOT Vitest auto-snapshots — committed text files give reviewable Git diffs when format changes. One expected file per IR fixture above (e.g. `single-button.mdx` is the expected emit of `single-button.ts`).
- **D5-21:** **Test files** under `packages/mdx/tests/`:
  - `tests/render.test.ts` — pure render assertions (no FS); reads IR fixture + expected MDX fixture, calls `renderComponent()`, asserts string equality.
  - `tests/writer.test.ts` — FS round-trip via `fs.mkdtempSync(os.tmpdir() + '/mdx-')` + `afterEach` cleanup. Asserts files written to disk match expected MDX bytes; asserts `EmitResult.written` lists the absolute paths.
  - `tests/cleanup.test.ts` — Epic E4 assertion. Run 1: emit IR with components A, B, C → 3 files. Run 2: emit IR with components A, C → assert B's file deleted, `EmitResult.removed` lists its path, A and C files unchanged. Bonus: place a user-authored `notes.mdx` (no `designspec.schemaVersion` in frontmatter) in the same directory; assert it's NOT deleted.
  - `tests/dryrun.test.ts` — call `emit(ir, { ...ctx, dryRun: true })`. Assert no files exist on disk after; assert `EmitResult.written` and `EmitResult.removed` still populated with planned paths.
  - `tests/roundtrip.test.ts` — 3-step: (1) emit fresh, (2) `fs.appendFileSync` user prose between body delimiter sections (or insert above the start delimiter), (3) emit again. Assert the user prose survived byte-for-byte; assert the reference block was regenerated.
  - `tests/determinism.test.ts` — call `renderComponent()` twice on the same input; `Buffer.from(output1).equals(Buffer.from(output2))` MUST be true. Repeat with `mdxEmitter().emit()` end-to-end into two separate temp dirs; compare each pair of files byte-for-byte.
  - `tests/delimiter-edge-cases.test.ts` — covers D5-08 edge cases: missing end delimiter (refuse-overwrite + warn Issue), multiple delimiters (collapse-outermost + warn), user moved markers (respect new position, no warn), description contains literal delimiter (warn + proceed).
  - `tests/kebab.test.ts` — D5-12 cases: PascalCase, camelCase, acronyms, special chars, collisions.
  - `tests/public-surface.test.ts` — mirrors `packages/figma/tests/public-surface.test.ts:1-61` exactly: `Object.keys(import('@designspec/mdx'))` is exactly `['mdxEmitter']`; type-only exports cover `MdxEmitterOptions`; placeholder constant is gone.
- **D5-22:** Helper `tests/helpers/silentLogger.ts` — copy from `packages/figma/tests/helpers/silentLogger.ts:14-30`. Captures `log.{debug,info,warn,error}` calls into an array for test assertion without printing. No shared test-helpers package exists yet (Phase 4 set the per-package-copy precedent for the ~30-LOC helper).

### Public-surface drift test (Phase 5 ships its own)

- **D5-23:** Add `packages/mdx/tests/public-surface.test.ts` mirroring the Phase 2 / 3 / 4 pattern. Asserts the runtime exports are exactly `['mdxEmitter']` and the type-only exports cover `MdxEmitterOptions`. Asserts `__designspec_mdx_placeholder` is gone. Bumps as Phase 5 grows.

### Dependencies + package.json updates

- **D5-24:** **One new runtime dependency**: `yaml: ~2.8.0` added to `packages/mdx/package.json` `dependencies`. ISC license. Justified above (D5-04). This breaks the Phase 4 zero-new-deps precedent intentionally — determinism guarantees outweigh the dep cost for the YAML escape surface.
- **D5-25:** No new devDependencies. Vitest, tsup, TypeScript already available via root workspace. `@types/node` already a root devDependency.
- **D5-26:** `packages/mdx/package.json` `scripts` section gains:
  - `"test": "vitest run"` (verify against current package.json — currently only `build` and `typecheck`; if absent, add).
- **D5-27:** Source files use the established type-import + `.js` runtime convention (Phase 1 D1-05 / Phase 2 D2-08 — `verbatimModuleSyntax: true`). Type imports from `@designspec/core` use the package's barrel: `import type { Ir, Component, Emitter, EmitContext, EmitResult, Issue } from '@designspec/core'`. Runtime imports: `import { warn, error, info } from '@designspec/core'`. **No deep-path imports** into `@designspec/core`'s internals.

### Changeset + version bump

- **D5-28:** ONE bundled changeset at end of phase. Bump type: **`minor`** (additive surface — first real `mdxEmitter` shipped). Under fixed-versioning (Phase 1 D1-14 + ADR-0007), all five packages bump to `0.4.0` even though only `@designspec/mdx` actually changed. Synchronized release. Narrative: one paragraph summarizing "Phase 5: MDX emitter — frontmatter + body composer with delimiter round-trip preservation, deterministic output, kebab-case filenames, frontmatter-marker cleanup, `mdxEmitter()` factory."

### Folded Todos

None — `gsd-sdk query todo.match-phase 5` returned `todo_count: 0`.

### Claude's Discretion

- **Exact YAML option set** for `yaml.stringify` (D5-05): the recommended baseline is documented above; the planner may add `singleQuote: false` or `lineWidth: 0` variants if a fixture surfaces a problem. Default to the documented set.
- **Exact regex for the delimiter pair** (D5-08): the planner picks the precise pattern. Default to `/<!-- designspec:reference:start -->[\s\S]*?<!-- designspec:reference:end -->/` (lazy quantifier on the inner content) for D5-08-edge-1. Greedy variant `[\s\S]*` for D5-08-edge-2 (collapse-outermost). The two variants live as named constants for clarity.
- **Exact wording of `warn`/`error`/`info` Issue messages** (D5-08, D5-12, D5-13). Planner picks. Defaults sketched inline above.
- **Whether to expose `MdxEmitterOptions.outDir` as a doc-only redundant field** (D5-16). Default NO — single-source-of-truth via `EmitContext.outDir` is cleaner. Planner may revisit if the documentation experience suffers.
- **Whether `composeBody` accepts `existingFile?` as an optional argument or always reads from the writer** (D5-08). Default: pass `existingFile?: string` as an argument (keeps `composeBody` pure). Writer reads the file, passes it in. Planner picks.
- **TS IR fixture re-use**: copy from `packages/core/tests/fixtures/` (recommended per D5-19) vs cross-package import vs synthesize fresh. Default copy. Planner picks.
- **Exact kebab-case rules for unicode / digits / leading underscores** (D5-12). Default to ASCII-only handling in v1; emit `warn` Issue for non-ASCII names with the recommendation to use `transforms.rename`. Planner refines.
- **Whether to emit `EmitResult.issues` from cleanup parse failures** (D5-13 last bullet). Default YES (info-level). Planner picks.
- **Empty-tables rendering** (D5-07): completely skip the section vs render with "(none)" placeholder. Default skip-section. Planner picks.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `docs/technical-spec.md` — **Architecture diagram (lines ~50-95)**, **IR shape (lines 92-182)**, **Emitter interface (lines 70-90)**, **MDX Output Format / Frontmatter schema / Body / Stability rules (lines 240-310)**, **Project Structure / `packages/mdx/src/` layout (lines 447-453)**, **Inter-package dependencies (lines 478-485)**, **Resolved Technical Question #4 — direct write, no atomic swap (line 556)**.
- `docs/backlog.md` — **Epic E (lines 273-316)**: E1 (Frontmatter serializer), E2 (Body serializer + delimiter + Notes section), E3 (File writer + kebab-case + preservation), E4 (Cleanup of removed components), E5 (`mdxEmitter()` factory).
- `docs/adr/0002-mdx-spec-format.md` — Confirms MDX as the spec format; YAML frontmatter; body verbatim Figma description + delimited generated section.
- `docs/adr/0003-one-way-sync.md` — One-way sync; CLI overwrites generated portions unconditionally; user content outside delimiters preserved.
- `docs/adr/0004-functional-pipeline.md` — Confirms the IR shape Phase 5 receives is post-pipeline.
- `docs/adr/0007-multi-package-architecture.md` — `Emitter` semver-committed from v1; `@designspec/core` is regular `dependencies`; synchronized fixed-versioning means Phase 5's bundled changeset bumps all five packages to `0.4.0`.
- `docs/examples/designspec.config.ts` — User-facing `mdxEmitter({ outDir: 'specs/components' })` import shape that Phase 5 must satisfy verbatim.
- `.planning/PROJECT.md` — Constraints (lines 70-84) for tech-stack lockings (Node ≥22, MIT license); `<decisions>` block for the seven LOCKED ADR decisions; D-04 (MDX-shaped, not MDX-required — line 97).
- `.planning/REQUIREMENTS.md` — REQ-mdx-emit (full requirement), REQ-non-functional (determinism + stability of MDX schema + Node 20+ portability), REQ-constraints (cross-cutting).
- `.planning/ROADMAP.md` — Phase 5 entry (lines 95-107) for the goal statement and five success criteria; depends on Phase 3 (IR shape from `core`).
- `.planning/phases/01-repo-scaffolding/01-CONTEXT.md` — D1-04 (`workspace:*`), D1-05 (`verbatimModuleSyntax: true`, `noUncheckedIndexedAccess`), D1-08 (root vitest `projects`), D1-11/D1-12 (package.json shape + types-first exports), D1-14 (fixed-versioning Changesets).
- `.planning/phases/02-core-ir-interfaces/02-CONTEXT.md` — D2-08 (split-form barrels under `verbatimModuleSyntax`), D2-13 (no console in non-CLI packages), D2-21 (flat top-level exports), **D2-23 (`Slot.nodeId` invariant — emitters MUST NOT serialize)**, **D2-24 (`source.pulledAt` invariant — emitters MUST strip)**, D2-25/D2-26 (test layout + TS-IR-fixture conventions).
- `.planning/phases/03-pipeline-built-in-transforms/03-CONTEXT.md` — D3-27 (Issue construction via `warn`/`error`/`info` helpers), D3-28 (no console in transforms — same applies to mdx emitter), D3-33 (one-bundled-changeset-per-phase precedent).
- `.planning/phases/04-figma-source-adapter/04-CONTEXT.md` — D4-07 (split-form public-surface barrel pattern), D4-22 (per-package public-surface drift test pattern), D4-25 (fixture strategy: TS for IR, separate file for external artifacts), D4-29 (Issue source-tag wrapping), D4-30 (no console; `ctx.log` only), D4-31 (one bundled minor changeset bumping all five packages).
- **Source files Phase 5 imports from**:
  - `packages/core/src/ir/types.ts` — full IR shape; lines 23-28 `pulledAt` doc comment; lines 108-115 `Slot.nodeId` doc comment.
  - `packages/core/src/interfaces/emitter.ts` — `Emitter`, `EmitContext`, `EmitResult` contracts.
  - `packages/core/src/interfaces/issue.ts` — `Issue`, `IssueLocation`, `warn`/`error`/`info` helpers.
  - `packages/core/src/interfaces/logger.ts` — `Logger` interface.
  - `packages/core/src/index.ts` — public surface to import from (`@designspec/core` barrel).
- **Phase-4 patterns to mirror exactly**:
  - `packages/figma/src/index.ts` — split-form public-surface barrel (D4-07).
  - `packages/figma/tests/public-surface.test.ts` — drift-test pattern (D4-22).
  - `packages/figma/tests/helpers/silentLogger.ts` — test logger pattern.
- **External references** (verified 2026-05-08):
  - `https://www.npmjs.com/package/yaml` — `yaml` (eemeli/yaml) v2.x, ISC license, latest 2.8.4 (2026-05-02), zero runtime deps.
  - `https://github.com/eemeli/yaml/blob/main/docs/03_options.md` — `sortMapEntries` accepts comparator receiving full `Pair` nodes.
  - `https://github.com/nodeca/js-yaml/issues/455` — `js-yaml`'s `sortKeys` comparator lacks parent-path context (open since 2017); rationale for rejecting `js-yaml`.
- `.planning/intel/SYNTHESIS.md`, `.planning/intel/decisions.md`, `.planning/intel/constraints.md` — Pre-roadmap synthesis cross-references.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

Phase 1 + 2 + 3 + 4 shipped most of what Phase 5 consumes:

- **`Emitter` + `EmitContext` + `EmitResult` interfaces** (`packages/core/src/interfaces/emitter.ts`): committed under semver from v1. `Emitter = { name: string; emit: (ir: Ir, ctx: EmitContext) => Promise<EmitResult> }`. `EmitContext = { log: Logger; outDir: string; dryRun: boolean }` — `outDir` is documented absolute (resolved by CLI from user config). `EmitResult = { written: string[]; removed: string[]; issues: Issue[] }`.
- **IR types** (`packages/core/src/ir/types.ts`): `Ir`, `Component`, `Prop` (discriminated union over boolean/text/instanceSwap), `Slot` with optional `nodeId` (line 108-115 — "Emitters MUST NOT serialize this field"), `TokenReference`, `VariantMatrix`, `TokenCollection`. Inline contracts: line 23-28 (`source.pulledAt` doc — "emitters MUST strip it before writing"), line 108-115 (`Slot.nodeId` — emitters MUST NOT serialize).
- **`Issue` + `IssueLocation` + `warn`/`error`/`info` helpers** (`packages/core/src/interfaces/issue.ts`): Phase 5 wraps every emitter-side issue with `source: 'emitter'` (per the cross-cutting Issue source-tag pattern established in Phase 4 D4-29).
- **`Logger` interface + `consoleLogger` reference impl** (`packages/core/src/interfaces/logger.ts`): synchronous; methods `debug | info | warn | error`. Phase 5 routes ALL logging through `ctx.log` (per Phase 2 D2-13).
- **`packages/mdx/` scaffolding** (Phase 1):
  - `package.json` — declares `@designspec/core: workspace:*`, `engines.node: ">=22"`, `sideEffects: false`, `type: "module"`, types-first exports. Phase 5 adds `yaml: ~2.8.0` to `dependencies` and a `scripts.test` line.
  - `tsup.config.ts` — already wired with `outExtension` callback + post-build `index.d.ts → index.d.mts` rename script. Phase 5 inherits unchanged.
  - `vitest.config.ts` — defines the `mdx` test project (`include: ['src/**/*.test.ts', 'tests/**/*.test.ts']`). Phase 5 inherits unchanged. No `vitest.live.config.ts` — Phase 5 has no live-test variant (no external API).
  - `src/index.ts` — single placeholder export `__designspec_mdx_placeholder = 'phase-1-scaffold'`. Phase 5 deletes the placeholder and ships the real public-surface barrel.
  - `tests/smoke.test.ts` — placeholder asserting the constant. Phase 5 replaces with a real test asserting `mdxEmitter()` returns an Emitter-shaped object.
- **TS IR fixtures** (`packages/core/tests/fixtures/`): `single-button.ts`, `multi-mode-tokens.ts`, etc. Phase 5 COPIES (not imports) the relevant ones into `packages/mdx/tests/fixtures/ir/` per D5-19 (cross-package test-internal imports break package encapsulation per D2-26).
- **`silentLogger` test helper** (`packages/figma/tests/helpers/silentLogger.ts:14-30`): captures Logger calls without printing. Phase 5 COPIES this helper into `packages/mdx/tests/helpers/silentLogger.ts` per D5-22.
- **`validateIr`** (`packages/core/src/index.ts:78`): NOT used by the emitter directly (the IR has already been validated by the source adapter + pipeline before reaching the emitter), but available if a defensive check is wanted in the live test.

### Established Patterns

These Phase 1+2+3+4 patterns constrain Phase 5:

- **`verbatimModuleSyntax: true`** (D1-05): every type-only import uses `import type` with `.ts` specifier (when crossing internal package files); runtime uses `.js`. Cross-package imports use the bare package name (`'@designspec/core'`) — the package.json `exports` field handles resolution.
- **Split-form barrels** (D2-08, D4-07): when a barrel exports both types and runtime values, two separate `export type { ... }` + `export { ... }` lines.
- **Flat top-level exports, no namespacing** (D2-21 / D2-06 / D4-07): Phase 5's `src/index.ts` exports `mdxEmitter` (and `MdxEmitterOptions` type) flat. No `mdxEmitter.factory` or similar nesting.
- **No `console.*` in non-CLI packages** (D2-13, D4-30): `ctx.log` is the only logging channel.
- **Tests live under `packages/<pkg>/tests/<concept>/`** (D1-08, D2-25, D4 layout): Phase 5 adds `tests/{render,writer,cleanup,dryrun,roundtrip,determinism,delimiter-edge-cases,kebab,public-surface,helpers,fixtures}/`.
- **TS fixtures for IR; `.mdx` text fixtures for emitted artifacts** (extending Phase 2 D2-26 / Phase 4 D4-25): IR inputs typed (TS catches drift); expected outputs text (snapshot diffing).
- **One bundled changeset per phase, minor bump** (D2-28, D3-33, D4-31 precedent): Phase 5 follows; `0.3.0` → `0.4.0` across all five packages.
- **Public-surface drift test per package** (D2-21 / D4-22 pattern): each package gets its own `tests/public-surface.test.ts`.
- **Per-package test helpers via copy** (D4 precedent): `silentLogger` lives in each package's `tests/helpers/` — no shared test-helpers package yet.

### Integration Points

- **Phase 4 (`@designspec/figma`)** is the source-side producer; its `figmaSource().pull()` returns the `Ir` Phase 5 emits. Phase 4 D4-09 step 7 stamps `Ir.source.pulledAt`; Phase 5 D5-11 strips it. Phase 4 produces `Slot.nodeId` (D4-16); Phase 5 D5-10 strips it.
- **Phase 7 (`designspec` CLI)** consumes `mdxEmitter()` per `designspec.config.ts`, calls `emit(ir, ctx)`, aggregates `EmitResult` into the change manifest (`.designspec/last-pull.json` → `components.{added,removed,renamed,modified}` and `issues[]`). The MDX emitter's `EmitResult.removed` flows into `components.removed` ONLY for the MDX-side accounting; Phase 7's CLI cross-correlates with the IR's component identity.
- **Phase 6 (`@designspec/style-dictionary`)** is parallel — runs against the same `Ir` post-pipeline. The two emitters do not interact directly. Phase 7's CLI invokes them in sequence.
- **`packages/core/tests/public-surface.test.ts`** — Phase 5 does NOT modify this file. Phase 5's own drift test lives at `packages/mdx/tests/public-surface.test.ts` (D5-23).
- **No live-test contract** — Phase 5 has no external service to hit (unlike Phase 4's Figma API). All tests run on `pnpm test`. No `vitest.live.config.ts` for `@designspec/mdx`.
- **CI matrix** (D1-19 — `windows-latest`, `ubuntu-latest`, `macos-latest` × Node 20 + 22): Phase 5's writer tests MUST work on Windows. Use `node:path.join` (cross-platform), `os.tmpdir()` for temp dirs, `fs.mkdtempSync` (cross-platform). Avoid hard-coded `/tmp` paths and forward-slash assumptions.
</code_context>

<specifics>
## Specific Ideas

- **Use `yaml` (eemeli/yaml) v2 pinned `~2.8.0` for frontmatter serialization** (D5-04, D5-05, D5-06). The decisive factor over `js-yaml` is the `sortMapEntries` comparator API — `yaml` passes full `Pair` nodes (so the comparator can implement the four-group-then-alphabetical rule cleanly), while `js-yaml`'s `sortKeys` comparator only sees the two key strings without parent-path context (nodeca/js-yaml#455 open since 2017). ISC license (MIT-compatible), zero runtime deps, actively maintained (latest 2.8.4 on 2026-05-02). Lock determinism with explicit option set + a `Buffer.equals` snapshot test that runs every CI cycle.
- **Pure `renderComponent()` boundary at `src/render.ts`** (D5-10, D5-11). Zero FS access, zero `Date.now()`/`crypto.randomUUID()`/environment reads. The `stripForEmit(ir)` pre-pass at the top of `emit()` produces a `SerializableIr` view that pre-strips `pulledAt`, `Slot.nodeId`, and per-component pre-sorts arrays. The renderer takes pre-stripped data — no conditional logic inside.
- **Hand-rolled regex slice for delimiter round-trip** (D5-08). Reject `remark`/`unified` AST round-trip — pulls in ~5MB and makes determinism dependent on upstream serialization. The delimiter shape (`<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->`) is locked by D-03 + D-04 specifically because plain-text scanning works. Edge cases handled explicitly via `warn` Issues that do NOT overwrite the file (preserve user content first; surface the problem second).
- **Frontmatter-marker discriminator for cleanup** (D5-13). Glob `<outDir>/*.mdx`, parse first ~512 bytes, check for `designspec.schemaVersion` key in the frontmatter — files WITH the marker are emitter-produced and may be deleted; files WITHOUT it are user-parked and left untouched. This protects the user's working files while satisfying Epic E4. Use `fs.readdir` + filter, NOT a glob library (zero new dep; one directory; sufficient).
- **`MdxEmitterOptions` is empty for v1 — `outDir` flows through `EmitContext.outDir`** (D5-16). The technical-spec example `mdxEmitter({ outDir: 'specs/components' })` is misleading; `outDir` is actually CLI-resolved and passed via the context, not the factory options. Keep the options shape so v1.x can add per-emitter config additively.
- **One new runtime dep: `yaml`. Zero new devDeps.** (D5-24, D5-25). Breaks Phase 4's zero-new-deps precedent intentionally — determinism guarantees outweigh the dep cost for the YAML escape surface. ISC license, MIT-compatible.
- **Test fixture strategy: TS IR + committed `.mdx` text** (D5-19, D5-20, D5-21). TS IR fixtures catch drift in the IR shape via the type-checker. Expected MDX outputs as committed `.mdx` text files give reviewable Git diffs when format changes — NOT inline strings (whitespace bugs invisible), NOT Vitest auto-snapshots (test-internal artifacts, not contract docs).
- **Cross-platform writer tests** (`code_context` Integration Points). Use `os.tmpdir()`, `fs.mkdtempSync`, `node:path.join`. CI matrix runs `windows-latest`; the determinism + cleanup tests must pass there too.
</specifics>

<deferred>
## Deferred Ideas

- **`remark`/`remark-mdx`/`unified` AST-based round-trip** — rejected for v1 (D5-09). Pulls in ~5MB of deps, determinism dependent on upstream serialization. Reconsider only if the hand-rolled regex hits genuinely-unfixable edge cases in real-world Figma descriptions.
- **`micromark`-based body parser** — rejected; middle-ground between regex and full AST that doesn't pay back the ~1MB cost for the v1 use case.
- **`js-yaml` for frontmatter** — rejected (D5-04). `sortKeys` comparator lacks parent-path context (nodeca/js-yaml#455). Add later only if `yaml` v2 ships a non-additive stringify change in a patch (extremely unlikely; locked by `~2.8.0` pin + determinism test).
- **Hand-rolled YAML emitter** — rejected (D5-04). Escaping correctness is a maintenance trap.
- **Per-variant MDX files** — explicitly out of scope (success criterion #1: one file per top-level component, NOT per variant). V2-variant-presence-encoding may add per-variant data inside the parent component's frontmatter; separate-files-per-variant is not on the v1 or v2 roadmap.
- **Drift detection** for locally-edited generated content — V2-drift-detection per REQUIREMENTS.md. v1 overwrites the delimited region unconditionally; users rely on Git history.
- **Atomic write-and-swap** for emit output — V2-atomic-write-swap per REQUIREMENTS.md. v1 writes directly per technical-spec Resolved Q#4.
- **Quarantine folder for cleanup** — explicitly rejected per backlog E4 ("No quarantine folder; users rely on Git history for recovery").
- **Glob library for cleanup** (`tinyglobby`, `fast-glob`) — rejected (D5-13). One directory, `fs.readdir` + filter is sufficient; zero new dep.
- **MDX runtime features (JSX in body)** — rejected by D-04. Files are MDX-shaped, not MDX-required.
- **`change-case` or `kebab-case` npm dep** — rejected (D5-12). In-package helper covers the v1 PascalCase / camelCase / acronym surface in ~30 LOC.
- **Per-atomic-plan changesets** — rejected per Phase 2 D2-28 / Phase 3 D3-33 / Phase 4 D4-31 precedent; one bundled changeset at end of phase.
- **Live-test variant** — Phase 5 has no external service; no `vitest.live.config.ts` needed.
- **Frontmatter schema-version migration tooling** — out of scope. v1 frontmatter is `schemaVersion: 1`; v2's bump is a future ADR's problem.
- **Custom user-configurable filename casing** (e.g. `snake_case`, `PascalCase`) — out of scope. Kebab-case is the locked v1 convention. Add later via `MdxEmitterOptions` if user need surfaces.
- **Cross-package shared test-helpers package** (`@designspec/test-helpers`) — out of scope. Phase 4 set the per-package-copy precedent for the ~30-LOC `silentLogger`; defer until 3+ packages duplicate the same helper.
- **Output formats other than MDX** (JSON, YAML, JSX, framework-specific) — V2-additional-output-formats per REQUIREMENTS.md.

### Reviewed Todos (not folded)

None — `gsd-sdk query todo.match-phase 5` returned `todo_count: 0`.
</deferred>
