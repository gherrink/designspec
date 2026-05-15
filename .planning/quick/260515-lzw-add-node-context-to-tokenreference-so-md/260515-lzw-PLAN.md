---
phase: 260515-lzw
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - packages/core/src/ir/types.ts
  - packages/core/src/transforms/groupVariants.ts
  - packages/figma/src/normalizer/tokenRefs.ts
  - packages/figma/tests/normalizer/tokenRefs.test.ts
  - packages/mdx/src/body/compose.ts
  - packages/mdx/src/frontmatter/stripForEmit.ts
  - packages/mdx/tests/body/compose.test.ts
  - .changeset/token-reference-node-name.md
autonomous: true
requirements: []
must_haves:
  truths:
    - "TokenReference accepts an optional nodeName string field (additive — old producers still typecheck)"
    - "Walker entry node (COMPONENT root) yields refs with no nodeName property; recursive descent yields refs with nodeName === child.name"
    - "Dedup collapses (property, tokenName, nodeName) tuples — same-name descendant siblings binding the same token produce ONE row; distinct-name descendants produce TWO"
    - "Top-level groupVariants merge respects the same 3-tuple dedup key"
    - "MDX `## Tokens` bullets render `- `{property}` (`{nodeName}`) → `{tokenName}`` when nodeName is defined; existing 2-part format when omitted"
    - "Public-surface drift test stays green (TokenReference shape change is additive)"
  artifacts:
    - path: "packages/core/src/ir/types.ts"
      provides: "TokenReference with optional nodeName field"
      contains: "nodeName?: string"
    - path: "packages/core/src/transforms/groupVariants.ts"
      provides: "Top-level tokensUsed merge dedup keyed on (property, tokenName, nodeName)"
    - path: "packages/figma/src/normalizer/tokenRefs.ts"
      provides: "Walker threads nodeName through walkNodeForRefs; extractTokenRefs dedup extends to 3-tuple"
    - path: "packages/mdx/src/body/compose.ts"
      provides: "renderAxisLevel + groupTokens bullet emission honors parenthesized nodeName format"
    - path: ".changeset/token-reference-node-name.md"
      provides: "Bundled minor changeset across 6 fixed-versioned packages"
  key_links:
    - from: "packages/figma/src/normalizer/tokenRefs.ts:walkNodeForRefs"
      to: "child.name"
      via: "recursive descent threads child.name as nodeName parameter"
      pattern: "walkNodeForRefs\\(child"
    - from: "packages/figma/src/normalizer/tokenRefs.ts:extractTokenRefs dedup Set"
      to: "(property, tokenName, nodeName ?? '') tuple"
      via: "Set key extends with \\x00 separator"
      pattern: "ref\\.property.*ref\\.tokenName.*nodeName"
    - from: "packages/core/src/transforms/groupVariants.ts:127-138"
      to: "(property, tokenName, nodeName ?? '') tuple"
      via: "Set key extends with \\x00 separator"
      pattern: "tu\\.property.*tu\\.tokenName.*nodeName"
    - from: "packages/mdx/src/body/compose.ts:renderAxisLevel bullet line"
      to: "ref.nodeName"
      via: "ternary in bullet template — `(\\`{nodeName}\\`)` only when defined"
      pattern: "nodeName.*\\?\\s*`\\(`"
---

<objective>
Add optional `nodeName?: string` to `TokenReference` so MDX `## Tokens` can disambiguate same-property bindings on different descendant nodes (e.g. button outer `border` vs icon `strokes[0]`). The figma walker stamps the originating child's `name` on descendant bindings; root-level bindings on the COMPONENT entry node carry NO `nodeName`. MDX renders the parenthesized format only when `nodeName` is present.

Purpose: Today's smoketest Button emits two `border → action.X.text` rows for the icon `shape` strokes that read identically to the actual button border. After this change the reader sees `- border (shape) → action.secondary.text` — node-context disambiguation without changing the schema for root bindings.

Output:
- `TokenReference` type extended with optional `nodeName` (purely additive)
- figma walker threads `nodeName` end-to-end with extended dedup
- MDX bullet renderer honors the new format in BOTH the atomic-Component (`groupTokens`) path and the variant-set per-cell (`renderAxisLevel`) path
- Bundled minor changeset
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.planning/quick/260515-lzw-add-node-context-to-tokenreference-so-md/260515-lzw-CONTEXT.md

# Source files that this plan modifies (key interfaces below)
@packages/core/src/ir/types.ts
@packages/core/src/transforms/groupVariants.ts
@packages/figma/src/normalizer/tokenRefs.ts
@packages/mdx/src/body/compose.ts
@packages/mdx/src/frontmatter/stripForEmit.ts

# Existing tests this plan extends
@packages/figma/tests/normalizer/tokenRefs.test.ts
@packages/mdx/tests/body/compose.test.ts

# Fixed-versioning + drift gate
@.changeset/config.json
@packages/core/tests/public-surface.test.ts

<interfaces>
<!-- Key contracts the executor needs — extracted; no codebase exploration required. -->

From packages/core/src/ir/types.ts (BEFORE):
```ts
export interface TokenReference {
  /** e.g. `"background"`, `"padding.x"`, `"typography.heading"`. */
  property: string
  /** Dot-path matching `TokenVariable.name`, e.g. `"color.brand.primary"`. */
  tokenName: string
}
```

From packages/core/src/ir/types.ts (AFTER — LOCKED):
```ts
export interface TokenReference {
  property: string
  tokenName: string
  /**
   * Originating descendant node name when the binding lives on a CHILD of the
   * COMPONENT root. OMITTED when the binding is on the root itself.
   *
   * Surfaced in MDX `## Tokens` as `- \`{property}\` (\`{nodeName}\`) → \`{tokenName}\``
   * to disambiguate same-property bindings across siblings (e.g. button outer
   * `border` vs descendant `shape` strokes both labeled `border`).
   */
  nodeName?: string
}
```

From packages/figma/src/client/types.ts:
```ts
export interface FigmaNodeBase {
  id: string
  name: string        // ← stamped onto refs by descendant walks
  type: string
  children?: FigmaNodeBase[]
  fills?: FigmaPaint[]
  strokes?: FigmaPaint[]
  effects?: FigmaEffect[]
  style?: FigmaTypeStyle
  styleOverrideTable?: StyleOverrideTable
}
```

From packages/figma/src/normalizer/tokenRefs.ts (current signatures):
```ts
export function extractTokenRefs(
  node: FigmaNodeBase,
  idLookup: Map<string, string>,
  issues: Omit<Issue, 'source'>[],
): TokenReference[]

function walkNodeForRefs(
  node: FigmaNodeBase,
  idLookup: Map<string, string>,
  refs: TokenReference[],
  issues: Omit<Issue, 'source'>[],
): void
// Current dedup key (lines 73-85 of file):
// `${ref.property}\x00${ref.tokenName}`
```

From packages/core/src/transforms/groupVariants.ts:127-138 (current merge dedup):
```ts
const seenTokens = new Set<string>()
const mergedTokensUsed: typeof sorted[number]['tokensUsed'] = []
for (const c of sorted) {
  for (const tu of c.tokensUsed) {
    const key = `${tu.property}\x00${tu.tokenName}`   // ← extend
    if (!seenTokens.has(key)) {
      seenTokens.add(key)
      mergedTokensUsed.push(tu)
    }
  }
}
```

From packages/mdx/src/frontmatter/stripForEmit.ts:72-75 (current tokensUsed sort):
```ts
tokensUsed: [...c.tokensUsed].sort((a, b) => {
  const pc = cmpStr(a.property, b.property)
  return pc !== 0 ? pc : cmpStr(a.tokenName, b.tokenName)
}),
// Must extend to break ties on nodeName ?? '' for determinism when two refs
// share (property, tokenName) but differ on nodeName.
```

From packages/mdx/src/body/compose.ts (two bullet-emission sites):
```ts
// Site 1 — renderAxisLevel (line ~155, variant-set per-cell path):
const bullets = sorted.map(r => `- \`${r.property}\` → \`${r.tokenName}\``).join('\n')

// Site 2 — renderTokensSection groupTokens path (line ~194, atomic Component):
const bullets = refs.map(r => `- \`${r.property}\` → \`${r.tokenName}\``).join('\n')

// Both sites become:
const fmt = (r: TokenReference): string =>
  r.nodeName !== undefined
    ? `- \`${r.property}\` (\`${r.nodeName}\`) → \`${r.tokenName}\``
    : `- \`${r.property}\` → \`${r.tokenName}\``
```

From packages/core/tests/public-surface.test.ts (drift gate — stays green):
```ts
// TokenReference is already in the typed _AssertTypeExports tuple (line 22-45).
// Adding an OPTIONAL field is type-additive — the existing import-then-export
// check at compile time still resolves; no new symbol added; no count change.
```
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Extend TokenReference type and groupVariants top-level dedup</name>
  <files>
    packages/core/src/ir/types.ts,
    packages/core/src/transforms/groupVariants.ts
  </files>
  <action>
Foundational type change + the one core-side dedup-key extension. Two surgical edits, single commit.

(1) `packages/core/src/ir/types.ts` — replace the existing `TokenReference` interface (lines 129-134) with the LOCKED form from `<interfaces>` above. Add `nodeName?: string` with the doc comment naming the parenthesized MDX format and the root-binding omission rule. Do NOT reorder existing fields; do NOT touch the JSDoc on `property` or `tokenName`. NO runtime imports are added (D2-08 architectural responsibility).

(2) `packages/core/src/transforms/groupVariants.ts` — extend the Set key at lines 127-138 from `${tu.property}\x00${tu.tokenName}` to `${tu.property}\x00${tu.tokenName}\x00${tu.nodeName ?? ''}`. Comment inline: `// Dedup tuple extended with nodeName (quick-260515-lzw) — matches extractTokenRefs and stripForEmit sort tertiary key.` Do NOT alter the surrounding loop, the `mergedTokensUsed.push(tu)` (which already preserves the `nodeName` field via spread-equivalent direct push), or any other merge step (props/slots/notes/composition).

Verify the type change is type-only / additive: no fixture in `packages/core/tests/fixtures/` carries `nodeName` yet (and they don't need to — the field is optional). The public-surface drift test should remain green because `TokenReference` is already in the type re-export tuple; adding an optional field does NOT add or remove a symbol.

NO test changes in this task — tests land alongside the figma walker change (Task 2) where they have observable behavior to assert against. The groupVariants extension is a forward-compat dedup — currently every TokenReference has `nodeName === undefined` so the new key reduces to `${property}\x00${tokenName}\x00` which is information-equivalent to today's behavior.

Commit message: `feat(quick-260515-lzw): add optional TokenReference.nodeName + extend groupVariants merge dedup`
  </action>
  <verify>
    <automated>pnpm --filter @designspec/core typecheck &amp;&amp; pnpm --filter @designspec/core test -- --run</automated>
  </verify>
  <done>
    - `TokenReference` interface has `nodeName?: string` with doc comment
    - `groupVariants.ts:127-138` Set key includes `${tu.nodeName ?? ''}` segment
    - All existing core tests still pass (no behavioral change yet)
    - Public-surface drift test passes (TokenReference still exported, no new symbols)
    - Atomic commit recorded
  </done>
</task>

<task type="auto">
  <name>Task 2: Thread nodeName through figma walker + extend dedup + regression tests</name>
  <files>
    packages/figma/src/normalizer/tokenRefs.ts,
    packages/figma/tests/normalizer/tokenRefs.test.ts
  </files>
  <action>
Thread `nodeName: string | undefined` through `walkNodeForRefs` so the OUTER call (entry node = COMPONENT root) stamps `undefined` on every emitted ref and recursive calls into `node.children` stamp `child.name`. Extend the in-extractor dedup Set key to the 3-tuple. Add 4 regression tests.

(1) `packages/figma/src/normalizer/tokenRefs.ts` changes:

  a) `extractTokenRefs` (lines 66-86): pass `undefined` as the new `nodeName` argument to the initial `walkNodeForRefs` call. Extend the dedup loop's Set key from `${ref.property}\x00${ref.tokenName}` to `${ref.property}\x00${ref.tokenName}\x00${ref.nodeName ?? ''}`. Update the doc-comment block (lines 33-37) to mention the 3-tuple key and the entry-node-stamps-undefined rule.

  b) `walkNodeForRefs` (lines 88-163): add a `nodeName: string | undefined` parameter (positional, after `node`). Inside the function:
     - Every `refs.push({ property, tokenName })` site (fills, strokes, effects) becomes `refs.push({ property, tokenName, ...(nodeName !== undefined ? { nodeName } : {}) })`. The spread-with-conditional pattern keeps the OUTPUT object literally free of a `nodeName: undefined` key — readers can rely on `'nodeName' in ref` semantics if they ever want to.
     - For typography paths via `extractTypographyRefs`, the helper also needs the new parameter; thread it through. Inside `extractTypographyRefs` the same spread-conditional pattern applies on its `refs.push` site.
     - In the recursion block (lines 156-162): replace `walkNodeForRefs(child, idLookup, refs, issues)` with `walkNodeForRefs(child, idLookup, refs, issues, child.name)`. The COMPONENT/COMPONENT_SET boundary guard (lines 158-159) is UNCHANGED.

  c) `extractTypographyRefs` (lines 165-184): add the same `nodeName: string | undefined` parameter (positional, before `propertyPrefix` for symmetry with `walkNodeForRefs`); spread-conditional on the single `refs.push` site.

  d) Update the property-string-convention doc block to note: "Each ref additionally carries `nodeName: <child.name>` when emitted by a descendant of the entry node; the entry node's own bindings carry NO `nodeName`."

Implementation note: it is tempting to use a class property or closure variable to "stamp" the nodeName. Don't. The function-parameter pattern matches the existing `idLookup`/`issues`/`refs` threading and stays grep-friendly.

(2) `packages/figma/tests/normalizer/tokenRefs.test.ts` — extend the existing dedup test 9 + add 4 NEW tests:

  a) **Test 9 (extend, not replace)** — currently asserts 2 refs after merging two same-name `FRAME` siblings. The siblings are named `'A'` and `'B'` — both bind strokes to `VariableID:1:1`. Under the new dedup-by-(property,tokenName,nodeName) rule, these TWO siblings now produce TWO rows (one with nodeName='A', one with nodeName='B') because their nodeNames differ. UPDATE test 9 to:
     - Rename both children to `'shape'` (matching the smoketest's actual icon-sibling case)
     - Assert `refs.length === 2` total (one for collapsed-`shape`-border with nodeName='shape', one for childC's `background` with nodeName='C')
     - Assert `refs[0]` is `{ property: 'border', tokenName: 'color.brand.primary', nodeName: 'shape' }`
     - Assert `refs[1]` is `{ property: 'background', tokenName: 'space.md', nodeName: 'C' }`
     Rename the test title to reflect (property, tokenName, nodeName) dedup tuple.

  b) **NEW test 13: root binding has NO nodeName** — construct a single COMPONENT node with a bound fill on its own `fills[0]` (no children). Assert `refs.length === 1`, `refs[0].property === 'background'`, `'nodeName' in refs[0]` is FALSE (use `expect(refs[0]).not.toHaveProperty('nodeName')`). This codifies the LOCKED "OUTER call stamps undefined" rule.

  c) **NEW test 14: descendant binding stamps child.name** — construct a COMPONENT root with one child FRAME named `'shape'` carrying a bound stroke. Assert `refs.length === 1`, `refs[0]` is `{ property: 'border', tokenName: 'color.brand.primary', nodeName: 'shape' }`.

  d) **NEW test 15: distinct-name descendant siblings stay separate** — construct a COMPONENT root with TWO children: one named `'shape'`, one named `'icon'`, both binding `strokes[0]` to the SAME variable. Assert `refs.length === 2`. Order: first-seen = `'shape'` first, `'icon'` second. Assert `refs[0].nodeName === 'shape'` and `refs[1].nodeName === 'icon'`, both with `property === 'border'`, both with same `tokenName`.

  e) **NEW test 16: TEXT descendant labeled 'label' threads nodeName through fills[0] → 'color'** — construct a COMPONENT root with one TEXT child named `'label'` carrying a bound `fills[0]`. Assert `refs.length === 1`, `refs[0]` is `{ property: 'color', tokenName: 'color.brand.primary', nodeName: 'label' }`. This exercises the interaction between BUG 2 (l0a's TEXT→'color' branch) and nodeName threading.

Verify-time gotcha: the existing test 7d ("non-COMPONENT children STILL recurse") today produces one ref with no nodeName. After this change, the inner FRAME is a descendant so its ref carries `nodeName: 'Inner Frame'`. Update test 7d's assertion to add `expect(refs[0].nodeName).toBe('Inner Frame')`. Similarly check tests 9 (already updated above), 6/7 (typography on a TEXT node passed AS THE ENTRY — these stay nodeName-free because they're root-entry), 7b/7c (zero refs — no assertion change needed), 8 (zero refs — no change), 10/11/12 (TEXT/FRAME nodes passed AS ENTRY — root-entry, stay nodeName-free).

Specifically, audit all existing tests in `tokenRefs.test.ts`:
- Tests passing a node DIRECTLY as the walker entry (no children) → ref has no nodeName → existing assertions keep working IF they don't enumerate all object keys. Audit `expect(refs[0]).toEqual({...})` style assertions (none in current file — all use property-by-property `.toBe`) and confirm none break.
- Tests constructing a parent with `children` (test 9, test 7b, test 7c, test 7d) → descendant refs gain nodeName → must update.

Commit message: `feat(quick-260515-lzw): thread nodeName through extractTokenRefs walker + extend dedup tuple`
  </action>
  <verify>
    <automated>pnpm --filter @designspec/figma test -- --run tests/normalizer/tokenRefs.test.ts</automated>
  </verify>
  <done>
    - `walkNodeForRefs` accepts `nodeName: string | undefined`; OUTER call stamps `undefined`; recursive call passes `child.name`
    - `extractTypographyRefs` threads the same parameter through
    - Every `refs.push` site uses spread-conditional so the object literally lacks a `nodeName` key when the binding is root-level
    - Dedup Set key is `${property}\x00${tokenName}\x00${nodeName ?? ''}`
    - Tests 9, 13, 14, 15, 16 pass — covering: same-name dedup, root-binding omission, descendant stamping, distinct-name retention, TEXT-descendant `'color'` interaction
    - Pre-existing tests 6/7/7b/7c/7d/8/10/11/12 still pass (7d updated to assert `nodeName: 'Inner Frame'`)
    - Full figma package test suite green
    - Atomic commit recorded
  </done>
</task>

<task type="auto">
  <name>Task 3: MDX bullet render + stripForEmit sort + compose tests + changeset</name>
  <files>
    packages/mdx/src/body/compose.ts,
    packages/mdx/src/frontmatter/stripForEmit.ts,
    packages/mdx/tests/body/compose.test.ts,
    .changeset/token-reference-node-name.md
  </files>
  <action>
Render the parenthesized format in BOTH MDX bullet-emission sites, extend the stripForEmit sort to use nodeName as the tertiary key (determinism guard), add 2 compose tests, and write the bundled minor changeset.

(1) `packages/mdx/src/body/compose.ts` — TWO bullet-emission sites:

  a) **`renderAxisLevel` leaf bullet** (line ~155, variant-set per-cell path): the current line is:
  ```ts
  const bullets = sorted.map(r => `- \`${r.property}\` → \`${r.tokenName}\``).join('\n')
  ```
  Extract a local helper just above this block (function expression or a const arrow inside `renderAxisLevel` is fine — keep the scope tight) named `formatTokenBullet(r)` that returns:
  - `` `- \`${r.property}\` (\`${r.nodeName}\`) → \`${r.tokenName}\`` `` when `r.nodeName !== undefined`
  - `` `- \`${r.property}\` → \`${r.tokenName}\`` `` otherwise
  Replace the `.map` callback with `formatTokenBullet`. The pre-existing ASCII-strict (property, tokenName) tuple sort STAYS — extending the sort to include nodeName here happens inside `stripForEmit` (which already pre-sorts before the data reaches `renderAxisLevel`); see step (2) below. Local sort here keeps its 2-key form for byte-identical stability against today's sort output when nodeName ties don't exist.

  b) **`renderTokensSection` groupTokens path** (line ~194, atomic Component path): the current line is:
  ```ts
  const bullets = refs.map(r => `- \`${r.property}\` → \`${r.tokenName}\``).join('\n')
  ```
  Hoist the same `formatTokenBullet` helper to **module scope** (above `renderNonDefaultCombinations`) so BOTH sites share it. Replace the `.map` callback in `renderTokensSection` with `formatTokenBullet`. Update `renderAxisLevel` to use the module-scope helper too (drop the local arrow if you wrote one in step a — single source of truth).

  Doc comment on the new helper:
  ```ts
  /**
   * D8-18 / quick-260515-lzw — bullet template for a single TokenReference.
   *
   * Root bindings (no nodeName): `- \`{property}\` → \`{tokenName}\``  (existing format)
   * Descendant bindings: `- \`{property}\` (\`{nodeName}\`) → \`{tokenName}\``  (new)
   *
   * Used by BOTH the atomic-Component path (`renderTokensSection` → groupTokens)
   * and the variant-set per-cell path (`renderAxisLevel`). Single helper to
   * keep the two paths drift-free.
   */
  ```

  Do NOT touch the WR-04 delimiter-scan block — `nodeName` is a NEW user-controllable token-bearing string field that lands inside the delimited region. EXTEND the existing tokenFieldsHit scan (around line 365) to also call `containsDelimiter(t.nodeName ?? '')` for top-level `c.tokensUsed` AND for `c.variants.entries[*].tokensUsed`. Add a comment: `// quick-260515-lzw: extend scan to nodeName — NEW user-controllable string field that lands inside the delimited region.`

(2) `packages/mdx/src/frontmatter/stripForEmit.ts` — extend the `tokensUsed` sort (line 72-75) tertiary key:
  ```ts
  tokensUsed: [...c.tokensUsed].sort((a, b) => {
    const pc = cmpStr(a.property, b.property)
    if (pc !== 0) return pc
    const tc = cmpStr(a.tokenName, b.tokenName)
    if (tc !== 0) return tc
    return cmpStr(a.nodeName ?? '', b.nodeName ?? '')   // ← tertiary key
  }),
  ```
  Comment: `// quick-260515-lzw: tertiary key on nodeName ?? '' for deterministic ordering when (property, tokenName) ties across nodeName-distinct descendants.`

(3) `packages/mdx/tests/body/compose.test.ts` — add 3 new tests:

  a) **Test 21 — atomic-Component bullet renders parenthesized format for descendant binding** (locked decision #5): construct a component where `tokensUsed: [{ property: 'border', tokenName: 'action.secondary.text', nodeName: 'shape' }]` and `variants: null` (atomic path). Call `composeBody`. Assert `r.body` contains the exact substring `` `- \`border\` (\`shape\`) → \`action.secondary.text\`` ``.

  b) **Test 22 — root binding still renders 2-part format (regression guard for locked decision #6)**: same as test 21 but `tokensUsed: [{ property: 'border', tokenName: 'action.secondary.border' }]` (NO nodeName). Assert `r.body` contains `` `- \`border\` → \`action.secondary.border\`` `` AND does NOT contain `` `(`` `` (no opening parenthesis-backtick on that bullet line — use a regex anchored on the bullet that asserts no `(\`` precedes the arrow on that specific line).

  c) **Test 23 — variant-set per-cell path honors the format** (renderAxisLevel — exercises Site 1): construct a component with `variants: { axes: [{ name: 'state', values: ['default'] }], entries: { 'state=default': { tokensUsed: [{ property: 'border', tokenName: 'action.secondary.text', nodeName: 'shape' }, { property: 'border', tokenName: 'action.secondary.border' }] } } }`. Call composeBody. Assert the body contains BOTH:
     - `` `- \`border\` → \`action.secondary.border\`` `` (root binding, no parens)
     - `` `- \`border\` (\`shape\`) → \`action.secondary.text\`` `` (descendant binding, parens)
     This is the smoking-gun smoketest case from CONTEXT.md `<domain>`.

  d) **OPTIONAL test 24 — WR-04 delimiter scan extends to nodeName**: construct a component with `tokensUsed: [{ property: 'background', tokenName: 'ok', nodeName: `bad${DELIMITER_START}` }]`. Assert `r.issues.some(i => /token.*reserved delimiter/.test(i.message))` is true. (Add this only if delimiter-scan extension was implemented in step 1.)

(4) `.changeset/token-reference-node-name.md` — bundled minor changeset:
  ```md
  ---
  "@designspec/core": minor
  "@designspec/figma": minor
  "@designspec/mdx": minor
  "@designspec/style-dictionary": minor
  "designspec": minor
  "@designspec/figma-plugin": minor
  ---

  Add optional `nodeName?: string` to `TokenReference`. The figma normalizer
  stamps the originating descendant node's `name` on bindings that live below
  the COMPONENT root; root-level bindings carry no `nodeName`. MDX `## Tokens`
  renders descendant bindings as ``- `{property}` (`{nodeName}`) → `{tokenName}` ``
  to disambiguate same-property bindings across siblings (e.g. button outer
  `border` vs descendant `shape` strokes both labeled `border`). Dedup tuples
  in `extractTokenRefs` and `groupVariants` merge extend to
  `(property, tokenName, nodeName)`. Additive — no breaking changes.
  ```

  Fixed-versioning across all 6 packages per `.changeset/config.json`. The TokenReference change is additive (optional field) so the public-surface drift test stays green — minor (not patch) because the visible MDX output format changes for users with descendant-bound tokens, and minor (not major) because no existing producer or consumer needs code changes.

Commit message: `feat(quick-260515-lzw): MDX renders parenthesized nodeName + stripForEmit sort + bundled minor changeset`
  </action>
  <verify>
    <automated>pnpm test -- --run &amp;&amp; pnpm --filter @designspec/core test -- --run tests/public-surface.test.ts</automated>
  </verify>
  <done>
    - Module-scope `formatTokenBullet` helper exists in `packages/mdx/src/body/compose.ts`
    - Both bullet-emission sites (`renderAxisLevel` leaf + `renderTokensSection` atomic) call the helper
    - WR-04 delimiter scan also calls `containsDelimiter(t.nodeName ?? '')` on top-level AND per-cell entries
    - `stripForEmit.ts` tokensUsed sort has tertiary key on `nodeName ?? ''`
    - Tests 21, 22, 23 pass; test 24 passes (if added)
    - `.changeset/token-reference-node-name.md` exists with all 6 packages at `minor`
    - Full `pnpm test` green across all packages (no fixture or snapshot regressions — IR fixtures don't carry `nodeName` so visible output for them is unchanged)
    - `packages/core/tests/public-surface.test.ts` still green (TokenReference still exported; no symbol drift)
    - Atomic commit recorded
  </done>
</task>

</tasks>

<verification>
After all 3 tasks complete:

1. **Build + typecheck across the workspace** —
   ```bash
   pnpm -r build && pnpm typecheck
   ```
   No new TS errors; all packages build clean.

2. **Full test suite green** —
   ```bash
   pnpm test -- --run
   ```
   All ~912+ tests pass. Net new tests: ~7 (4 in tokenRefs.test.ts + 3 in compose.test.ts). Modified tests: tokenRefs.test.ts test 7d and test 9.

3. **Public-surface drift** —
   ```bash
   pnpm --filter @designspec/core test -- --run tests/public-surface.test.ts
   pnpm --filter @designspec/figma test -- --run tests/public-surface.test.ts
   pnpm --filter @designspec/mdx test -- --run tests/public-surface.test.ts
   ```
   All green — `TokenReference` shape is additive, no new exports.

4. **Changeset validates** —
   ```bash
   pnpm changeset status
   ```
   Reports 6 packages at minor.

5. **No accidental snapshot updates** — `git status` shows ZERO modifications under `tests/__snapshots__/` and ZERO modifications to any `packages/mdx/tests/fixtures/ir/*.ts` (the IR fixtures don't carry `nodeName` so their rendered output is unchanged). Modifications confined to `src/` and `tests/` files listed in `files_modified`.

6. **Manual reverify (documented in SUMMARY.md, NOT in this plan's scope)** — `cd sandbox/smoketest && designspec pull` and confirm Button MDX `## Tokens` now shows `- \`border\` (\`shape\`) → \`action.secondary.text\`` rows for icon strokes instead of bare duplicated `- \`border\` → \`action.secondary.text\``.
</verification>

<success_criteria>
- `TokenReference` interface in `packages/core/src/ir/types.ts` carries optional `nodeName?: string`
- `walkNodeForRefs` and `extractTypographyRefs` accept and thread `nodeName: string | undefined`; OUTER call passes `undefined`, recursive call passes `child.name`
- Every `refs.push` site uses spread-conditional so root-binding refs LITERALLY lack a `nodeName` key
- Dedup Set keys in BOTH `extractTokenRefs` (in-extractor) AND `groupVariants:127-138` (top-level merge) extend to `${property}\x00${tokenName}\x00${nodeName ?? ''}`
- `stripForEmit` tokensUsed sort extends to tertiary key `cmpStr(a.nodeName ?? '', b.nodeName ?? '')`
- Module-scope `formatTokenBullet` helper renders the parenthesized format when `nodeName !== undefined`; both `renderAxisLevel` and `renderTokensSection` call it
- WR-04 delimiter scan extends to `nodeName`
- 7 new tests pass (5 figma + 2-3 mdx); 2 modified tests (figma 7d + 9) still pass
- Bundled minor changeset across 6 packages
- Public-surface drift test stays green
- 3 atomic commits land on the worktree
</success_criteria>

<output>
After completion, create `.planning/quick/260515-lzw-add-node-context-to-tokenreference-so-md/260515-lzw-SUMMARY.md`. The SUMMARY documents:
- All 3 atomic commit shas
- Manual reverify protocol: `cd sandbox/smoketest && designspec pull` → confirm Button MDX shows `(\`shape\`)` rows for icon strokes
- The test count delta (~7 new, 2 modified, total before vs after)
- Confirmation that no IR fixtures under `packages/mdx/tests/fixtures/ir/` required updates (additive field, hand-rolled IR fixtures don't exercise the figma walker)
</output>
