# Quick Task 260515-lzw: add node-context to TokenReference — Context

**Gathered:** 2026-05-15
**Status:** Ready for planning

<domain>
## Task Boundary

Today's smoketest Button (`variant=secondary, size=m, state=default`) emits this `## Tokens` cell:

```
##### state=default
- `background` → `action.secondary.background`
- `border`     → `action.secondary.border`
- `border`     → `action.secondary.text`
- `color`      → `action.secondary.text`
```

The two `border` rows are real — they exist in Figma — but the MDX label is ambiguous. Walked the Figma artifact:

| Node | type | bound prop | token |
|------|------|------------|-------|
| `variant=secondary, size=m, state=default` (COMPONENT root) | COMPONENT | `fills[0]` | `action.secondary.background` |
| ↑ | COMPONENT | `strokes[0]` | `action.secondary.border` |
| `label` | TEXT | `fills[0]` | `action.secondary.text` |
| `shape` (×2 — mirrored icons) | VECTOR | `strokes[0]` | `action.secondary.text` |

So the second `border → action.secondary.text` is the **icon's** stroke, not the button's outer border. The walker is faithful; the labeling scheme drops the node-name disambiguation.

**Target end-state**:

```
##### state=default
- `background` → `action.secondary.background`
- `border`     → `action.secondary.border`
- `border` (shape) → `action.secondary.text`
- `color`  (label) → `action.secondary.text`
```

Reader can now tell: button border vs icon stroke. Icon nodes are shared across multiple variants (mirrored `shape` siblings), but dedup folds them into one row.

</domain>

<decisions>
## Implementation Decisions (LOCKED)

### Field name: `nodeName?: string` (LOCKED)

`TokenReference` (packages/core/src/ir/types.ts) gets an optional third field:

```ts
type TokenReference = {
  property: string
  tokenName: string
  nodeName?: string   // omitted when binding is on the COMPONENT root
}
```

Plain `nodeName` over alternatives like `nodeContext`, `boundOn`, `nodePath`:
- Reads naturally alongside `property` and `tokenName`.
- v1 stores just the leaf node's `name`. Full path (parent.child) is deferred — if we ever need it, `nodeName` extends naturally to dotted form without renaming the field. The semantic intent is "the node this binding lives on," and the figma `node.name` is exactly that.

### Root binding: omit `nodeName` entirely (LOCKED)

When the bound paint is on the COMPONENT root's own `fills` / `strokes` / `effects`, the resulting `TokenReference` has NO `nodeName` field. Only descendants stamp it.

Rationale: the root's bindings are the "default" — they describe the component itself, not a sub-element. The cell heading (`##### state=default`) already names the component slot; repeating it in every row would be noise.

Walker mechanics: `extractTokenRefs(node, ...)` is called with the COMPONENT root as the entry node. The OUTER call's bindings on that root are stamped with `nodeName: undefined` (omitted). Recursive calls on descendants (`children`) stamp with `nodeName: child.name`. Implementation note: the easiest pattern is to pass a `nodeName: string | undefined` argument through the walker that starts as `undefined` for the entry and becomes the child's name on recursion.

### MDX rendering format: parenthesized after property (LOCKED)

```
- `border` → `action.secondary.border`           ← root binding, no nodeName
- `border` (shape) → `action.secondary.text`     ← descendant, parenthesized
```

Format spec:
- Root bindings (no nodeName): `- \`{property}\` → \`{tokenName}\`` (existing format)
- Descendant bindings: `- \`{property}\` (\`{nodeName}\`) → \`{tokenName}\``

The parenthesized `(\`shape\`)` is back-tick-wrapped so it renders as inline code, matching the visual weight of the other identifiers.

Implementation lives in `packages/mdx/src/body/compose.ts` — search for `renderTokensSection` / the bullet emission. Both the variant-set leaf path (today's nested-by-axis layout from quick-260515-h0l) AND the atomic-Component path through `groupTokens()` need to honor the same format.

### Dedup semantics: collapse on `(property, tokenName, nodeName)` (LOCKED)

The dedup key in `extractTokenRefs` (packages/figma/src/normalizer/tokenRefs.ts) extends from:

```ts
`${property}\x00${tokenName}`
```

to:

```ts
`${property}\x00${tokenName}\x00${nodeName ?? ''}`
```

Effect: two `shape` siblings binding their strokes to the same token → ONE row in the IR. Two distinctly-named descendants binding to the same token → TWO rows (one per nodeName).

Same dedup contract applies in `groupVariants.ts` top-level merge (`packages/core/src/transforms/groupVariants.ts:127-138`) — extend the Set key the same way so the merged Component's `tokensUsed` union doesn't reintroduce same-named duplicates across siblings.

### Claude's Discretion

- Exact location of the `nodeName` thread in the walker — the planner picks (e.g. add a parameter to `walkNodeForRefs`, or pass via a closure). The constraint is: the OUTER call (entry node = COMPONENT root) yields refs with `nodeName: undefined`; recursive calls into `node.children` yield refs with `nodeName: child.name`.
- Whether to also extend the `typography` and `typography.overrides[*]` field paths with `nodeName` — TEXT nodes typically ARE descendants of the COMPONENT root, so they'd carry `nodeName: 'label'` (or similar). Planner verifies this works through the existing typography path (D4-18 / D4-19) consistently.
- Fixture update strategy — many existing fixtures have descendant-bound tokens. The new `nodeName` field is optional, so old fixtures still typecheck, but their generated output (extractor + MDX render) will change. Planner enumerates the existing fixtures and updates them as part of the same task that adds the nodeName threading, NOT as a separate "fix snapshots" task.
- Changeset shape — bundled minor across all 6 fixed-versioned packages (`TokenReference` extension is additive, public-surface drift test stays GREEN since the field is optional and the type itself isn't a new exported symbol). Planner confirms by reading `.changeset/config.json` and `packages/core/tests/public-surface.test.ts`.

</decisions>

<specifics>
## Specific Ideas

**Files in scope:**

- `packages/core/src/ir/types.ts` — extend `TokenReference` with `nodeName?: string`.
- `packages/core/src/transforms/groupVariants.ts` — extend the Set key in the top-level merge at lines 127-138 to include `nodeName ?? ''`.
- `packages/figma/src/normalizer/tokenRefs.ts` — thread `nodeName` through `walkNodeForRefs`; the OUTER call (entry node) stamps `undefined`; recursive descent stamps `child.name`. Extend the dedup Set key at the end of `extractTokenRefs` (introduced in quick-260515-l0a) to include `nodeName`.
- `packages/mdx/src/body/compose.ts` — render `- \`{property}\` (\`{nodeName}\`) → \`{tokenName}\`` when `nodeName` is defined; existing format for root bindings.
- Tests:
  - `packages/figma/tests/normalizer/tokenRefs.test.ts` — regression tests for nodeName threading, root binding has no nodeName, same-name descendants collapse via dedup, distinct-name descendants stay separate.
  - `packages/mdx/tests/body/compose.test.ts` (or similar) — render assertions for the parenthesized `(\`nodeName\`)` format; root bindings unchanged.
  - `packages/mdx/tests/render.test.ts` — end-to-end multi-axis fixture with nodeName-bearing entries; assert MDX output.
  - Existing fixtures with descendant-bound tokens need updates (planner enumerates).

**Regression tests:**

1. Component with stroke on root AND stroke on descendant `'shape'` bound to different tokens → two refs: root one has no `nodeName`, descendant one has `nodeName: 'shape'`.
2. Two descendant siblings both named `'shape'` both binding strokes to the same token → ONE row in the output (dedup-by-tuple collapses).
3. Two distinctly-named descendants (`'shape'` vs `'icon'`) both binding strokes to the same token → TWO rows, one per nodeName.
4. TEXT node `'label'` with `fills[0]` bound → `{ property: 'color', tokenName: ..., nodeName: 'label' }`.
5. MDX render: a TokenReference with `nodeName: 'shape'` produces `- \`border\` (\`shape\`) → \`action.secondary.text\``.
6. MDX render: a TokenReference WITHOUT `nodeName` produces the existing format (regression-guard).

**Manual reverify** (out of plan scope — documented in SUMMARY.md):
```
cd sandbox/smoketest && designspec pull
```
Expect Button MDX `## Tokens` cell with `- \`border\` (\`shape\`) → \`action.secondary.text\`` rows for icon strokes.

</specifics>

<canonical_refs>
## Canonical References

- **quick-260515-h0l** (just shipped) — populated `VariantMatrix.entries[cellKey].tokensUsed` and rendered `## Tokens` nested-by-axis. This task piggybacks on that rendering path; per-cell bullets gain optional node-context.
- **quick-260515-l0a** (just shipped) — added the dedup Set in `extractTokenRefs` (Set keyed by `${property}\x00${tokenName}`); this task extends that key with `\x00${nodeName ?? ''}`.
- **D4-17 / D4-18 / D4-19** — property-string conventions for fills/strokes/effects/typography. nodeName is orthogonal — it carries WHERE the binding lives, not WHAT property is bound.
- **TokenReference** at `packages/core/src/ir/types.ts` — existing shape `{ property, tokenName }`; this task adds an optional third field.

</canonical_refs>
