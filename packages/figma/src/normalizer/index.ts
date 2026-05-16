import type { Component, Ir, Issue, Logger, TokenCollection, TreeNormalizerOptions } from '@designspec/core'
import type {
  FigmaComponentNode,
  GetFileResponse,
  GetLocalVariablesResponse,
} from '../client/types.ts'
import { groupVariantsHelper, warn } from '@designspec/core'
import { buildComponentKeyToName, extractComponentNodes } from '../extractor/components.js'
import { normalizeComponent } from './components.js'
import { normalizeComponentName } from './names.js'
import { normalizeTokens } from './tokens.js'
import { collapseTree } from './tree.js'

/**
 * Default normalizer (D4-08, D4-09).
 *
 * Composes the figma adapter's full pipeline imperatively. CRUCIALLY: this
 * does NOT route through the core pipeline runner (D4-08 rationale). The
 * runner stamps `source: 'transform'` on every issue (per
 * `packages/core/src/pipeline/runner.ts:28-30`), but D8 mandates
 * `source: 'source'` for adapter-side issues. `groupVariantsHelper` was
 * deliberately split from the Transform factory (per
 * `packages/core/src/transforms/groupVariants.ts:25-32` doc-comment) so
 * non-Transform callers like this one can stamp source themselves.
 *
 * Issues route via `ctx.log.warn`/`info`/`debug` — implicit `source: 'source'`
 * per D4-29 (the figma adapter is the boundary that stamps).
 *
 * Order (D4-09 7-step):
 *   1. normalizeTokens(varsResponse) → token IR + issues
 *   2. Build numericId → tokenName lookup over the variables Record
 *   3. extractComponentNodes(file.document, file.components, file.componentSets)
 *      → list of {node, parentSetKey?}
 *   4. buildComponentKeyToName(file) → Map<componentKey, name> (Pass 1)
 *   5. Per-component normalization via normalizeComponent
 *   6. For each COMPONENT_SET, groupVariantsHelper with parentSetKey predicate
 *   7. Set Ir.source.pulledAt to a fresh ISO timestamp (D2-24 — emitters strip)
 *
 * Multi-axis variant sets (260515-cfa Task 3): All VARIANT axes thread
 * through `variants.axes` in cpd insertion order. Multi-axis is the
 * default behavior; no flatten-to-notes. Per-axis defaults validate
 * independently via `applyAxisDefaults`.
 */

/** Pinned designspec schema version surfaced on every IR via `source.designspecVersion`. */
const DESIGNSPEC_VERSION = '0.3.0'

/**
 * WR-03 (08.2-REVIEW): the merged Component produced by `groupVariantsHelper`
 * has its `id` computed via `slugify(opts.into.name)` (see
 * `packages/core/src/transforms/groupVariants.ts:53-54`); looking it up by
 * `name === setName` would return the FIRST sibling sharing that name in the
 * components array (e.g. an atomic top-level `Button` COMPONENT inserted in
 * step 5 would shadow the merged `Button` COMPONENT_SET). Mirror the
 * helper's slugify formula here so the lookup keys on the deterministic id
 * the helper actually assigns. Kept in sync with `groupVariants.ts`'s
 * private `slugify` — both produce `cmp-{lowercase-dashed-name}`.
 */
function mergedComponentId(setName: string): string {
  return `cmp-${setName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`
}

export interface DefaultNormalizerInput {
  file: GetFileResponse
  variables: GetLocalVariablesResponse
  fileId: string
}

export function defaultNormalizer(
  input: DefaultNormalizerInput,
  log: Logger,
  treeOpts?: TreeNormalizerOptions,
): Ir {
  // Step 1: normalize tokens
  const { collections, issues: tokenIssues } = normalizeTokens(input.variables)
  for (const i of tokenIssues) routeIssue(i, log)

  // Step 2: build numericId → tokenName lookup over the variables Record. The
  // lookup uses Figma's numeric `VariableID:N:M` ids as keys (matching the
  // `boundVariables.<field>.id` shape consumed by extractTokenRefs) and emits
  // the dot-path `TokenVariable.name` produced by `normalizeTokens` (Pitfall 3
  // — iterate the Record via Object.values).
  const tokenIdLookup = buildTokenIdLookup(input.variables)

  // Step 3 + 4: extract nodes + build componentKey → name lookup (Pass 1).
  // The lookup carries normalized names so groupVariants matching uses the
  // IR-shaped name across both leaf components and parent COMPONENT_SET nodes.
  //
  // 260515-cfa Bug A: thread `components` + `componentSets` Records through
  // so the extractor can resolve REST-path `node.key` (the field is absent
  // on COMPONENT/COMPONENT_SET nodes inside `document.children` on REST; the
  // hash lives only on the outer Records' inner `.key` field).
  const extracted = extractComponentNodes(
    input.file.document,
    input.file.components ?? {},
    input.file.componentSets ?? {},
  )
  const componentKeyToName = buildComponentKeyToName(input.file)
  for (const e of extracted) {
    componentKeyToName.set(e.node.key, normalizeComponentName(e.node.name))
    // WR-01 (08.4-REVIEW): also normalise the node-id keyed entry written by
    // `buildComponentKeyToName`. The producer's D8.4-04 branch stores the
    // parent COMPONENT_SET name verbatim at the node-id slot for variant-cell
    // COMPONENTs; without this override the node-id entry carries a RAW Figma
    // name while every other path projects normalised names onto
    // `Component.name` (e.g. `mdx/render.ts:deriveComposition` collects
    // `InstanceNode.componentName` and joins it against the normalised
    // `Component.name` set — a hypothetical parent-set name like `"foo=bar"`
    // would land RAW here and surface as a dangling composition entry that
    // does not match any `Component.name`). Re-normalising the producer's
    // resolved value (rather than `e.node.name`) preserves D8.4-04 / D8.4-05
    // semantics: the producer decides which name applies (parent-set walk
    // vs. silent fallback to meta.name); the normaliser only strips the
    // `=…` annotation. Defensive `typeof === 'string'` guard mirrors the
    // two-step coercion used by `resolveNodeKey` and `buildComponentKeyToName`
    // (`components.ts:48-63`, `:171-181`).
    const producerResolved = componentKeyToName.get(e.node.id)
    if (typeof producerResolved === 'string') {
      componentKeyToName.set(e.node.id, normalizeComponentName(producerResolved))
    }
  }

  // Step 5: per-component normalization. COMPONENT_SET nodes themselves do NOT
  // produce Components — their COMPONENT children become the IR Components and
  // groupVariantsHelper folds them into a single parametric Component below.
  let components: Component[] = []
  const setNodesByKey = new Map<string, FigmaComponentNode>()
  for (const e of extracted) {
    if (e.node.type === 'COMPONENT_SET') {
      setNodesByKey.set(e.node.key, e.node)
      continue
    }
    if (e.node.type !== 'COMPONENT')
      continue
    // D8.3-05 — Look up the parent COMPONENT_SET node so `normalizeComponent`
    // can merge its `componentPropertyDefinitions` (the non-VARIANT defs:
    // TEXT / BOOLEAN / INSTANCE_SWAP) with the variant child's own. The
    // `setNodesByKey` Map was populated in the COMPONENT_SET branch above
    // (lines 109-111), so the lookup is O(1). Standalone components return
    // `undefined` here; the merge collapses cleanly inside `normalizeComponent`.
    const parentSetNode = e.parentSetKey ? setNodesByKey.get(e.parentSetKey) : undefined
    const { component, issues } = normalizeComponent(
      e.node,
      e.parentSetKey,
      parentSetNode,
      componentKeyToName,
      tokenIdLookup,
      input.file.components,
      log,
    )
    for (const i of issues) routeIssue(i, log)
    components.push(component)
  }

  // Step 6: variant grouping per COMPONENT_SET.
  //
  // The `match` predicate uses `componentToParentSet` lookup keyed by
  // `Component.source.figmaKey` — a Component belongs to set S iff its
  // figmaKey was extracted with parentSetKey === S (Pitfall 5 / D4-09 step 6).
  const componentToParentSet = new Map<string, string>()
  for (const e of extracted) {
    if (e.parentSetKey && e.node.type === 'COMPONENT') {
      componentToParentSet.set(e.node.key, e.parentSetKey)
    }
  }

  for (const [setKey, setNode] of setNodesByKey) {
    const setName = normalizeComponentName(setNode.name)
    // 260515-cfa Task 3: pickVariantAxis returns ALL VARIANT axes; orchestrator
    // threads them through groupVariantsHelper's `into.axes: AxisSpec[]`.
    const { axes } = pickVariantAxis(setNode, setName, log)

    const { ir: nextIr, issues } = groupVariantsHelper(
      irShell(collections, components, input),
      {
        match: c => componentToParentSet.get(c.source.figmaKey) === setKey,
        into: {
          name: setName,
          // Per axis: pull the value from the Figma child name's `key=value`
          // segment. Each AxisSpec carries its own axisKey so multi-axis
          // sibling names like `'Variant=Primary, Size=md'` split correctly.
          //
          // `defaultValue` is intentionally NOT forwarded to the helper —
          // the helper stays free of figma's per-axis-default validation
          // logic per D8-05 (`applyAxisDefaults` post-mutates with full
          // validation + warns below).
          axes: axes.map(a => ({
            name: a.name,
            axisKey: a.axisKey,
            valueFromName: (c: Component) => extractAxisValueFromFigmaName(c.source.figmaName, a.axisKey),
          })),
        },
      },
    )
    for (const i of issues) routeIssue(i, log)
    components = nextIr.components

    // D8-05 (post-mutation per RESEARCH.md Pitfall 6): thread each axis's
    // `componentPropertyDefinitions.<axis>.defaultValue` into the merged
    // Component's `variants.axes[i].default`. Per-axis validation:
    //
    //   - If Figma supplied a string AND it appears in mergedAxis.values: assign.
    //   - Otherwise: omit `default` AND emit a warn Issue. No first-value
    //     synthesis (D8-05 explicit prohibition).
    //
    // Positional index matching: mergedAxes are emitted in the same order
    // as `opts.into.axes` (helper invariant), and `pickVariantAxis` returns
    // axes in cpd insertion order. The two orders match by construction.
    applyAxisDefaults(components, setName, axes, log)

    // Step 6.5 — collapseTree (D-12, D-13). Operates on the merged Component
    // post-grouping so it sees the variant-union node-set view (D-13).
    // WR-03 (08.2-REVIEW): look up by deterministic id (the formula
    // `groupVariantsHelper` uses internally, mirrored in `mergedComponentId`)
    // rather than by name — names are not guaranteed unique across the IR
    // (an atomic `Button` COMPONENT would shadow a `Button` COMPONENT_SET).
    const merged = components.find(c => c.id === mergedComponentId(setName))
    if (merged) {
      const result = collapseTree(merged, treeOpts)
      Object.assign(merged, result.component)
      for (const i of result.issues) routeIssue(i, log)
    }
  }

  // Step 6.5b — collapse atomic Components (those NOT inside a COMPONENT_SET).
  // The variant-union rule is trivially satisfied for atomic components
  // (1 variant === the union). Mirrors the merged-Component path above.
  for (const component of components) {
    if (component.variants !== null)
      continue // already collapsed inside the loop
    const result = collapseTree(component, treeOpts)
    Object.assign(component, result.component)
    for (const i of result.issues) routeIssue(i, log)
  }

  // Step 7: assemble final IR with a fresh pulledAt timestamp.
  return {
    source: {
      fileId: input.fileId,
      fileName: input.file.name,
      fileVersion: input.file.version,
      pulledAt: new Date().toISOString(),
      designspecVersion: DESIGNSPEC_VERSION,
    },
    tokens: collections,
    components,
  }
}

/**
 * Build numeric Figma id → IR-tokenName (dot-path) lookup. Used by
 * extractTokenRefs (Plan 07) to resolve `boundVariables.<field>.id` against the
 * IR's normalized dot-path names. Matches the same `/`→`.` rewrite used in
 * `normalizeTokens` (Plan 04) so the lookup outputs match `TokenVariable.name`.
 *
 * Pitfall 3: `meta.variables` is a Record, NOT an array — iterate via Object.values.
 */
function buildTokenIdLookup(response: GetLocalVariablesResponse): Map<string, string> {
  const lookup = new Map<string, string>()
  const variables = response.meta?.variables ?? {}
  for (const variable of Object.values(variables)) {
    lookup.set(variable.id, variable.name.replace(/\//g, '.'))
  }
  return lookup
}

/**
 * Pick all variant axes from a COMPONENT_SET's `componentPropertyDefinitions`
 * (260515-cfa Task 3 — multi-axis is now the default).
 *
 * Returns `{ axes }` in cpd insertion order:
 *   - cpd has >= 1 VARIANT entry → map each entry to an AxisDescriptor;
 *     no warn (multi-axis is the normal case).
 *   - cpd has 0 VARIANT entries but child names yield inferred keys → map
 *     all inferred keys to AxisDescriptors; KEEP the
 *     "componentPropertyDefinitions missing; inferred axes from child names"
 *     warn — it's the empty-cpd diagnostic and remains useful.
 *   - No VARIANT entries AND no inferred keys → single-element fallback
 *     `[{ name: 'variant', axisKey: 'variant' }]`.
 *
 * Per-axis `defaultValue` carries the raw Figma cpd defaultValue (when
 * string-valued). The caller (`applyAxisDefaults`) validates against the
 * merged axis values and post-mutates `merged.variants.axes[i].default`
 * with the "omit + warn" branch on absent/invalid defaults (D8-05).
 *
 * Order-preservation invariant: the returned axes order MUST match the
 * index ordering of `mergedAxes` produced by `groupVariantsHelper` so
 * `applyAxisDefaults` can positionally index-match.
 */
interface AxisDescriptor {
  name: string
  axisKey: string
  defaultValue?: string
}

function pickVariantAxis(
  setNode: FigmaComponentNode,
  setName: string,
  log: Logger,
): { axes: AxisDescriptor[] } {
  const cpd = setNode.componentPropertyDefinitions ?? {}
  const variantEntries = Object.entries(cpd).filter(([, def]) => def.type === 'VARIANT')
  if (variantEntries.length === 0) {
    // Attempt to infer axes from COMPONENT child names (Bug 2 fix — shipped
    // in quick-260515-b29; retained here verbatim with the multi-axis
    // return shape).
    const children = (setNode.children ?? []).filter(child => child.type === 'COMPONENT')
    const seenKeys = new Set<string>()
    const inferredKeys: string[] = []
    for (const child of children) {
      const segments = child.name.split(',').map(s => s.trim())
      for (const seg of segments) {
        const eq = seg.indexOf('=')
        if (eq === -1)
          continue
        const key = seg.slice(0, eq).trim()
        const value = seg.slice(eq + 1).trim()
        if (key.length === 0 || value.length === 0)
          continue
        if (!seenKeys.has(key)) {
          seenKeys.add(key)
          inferredKeys.push(key)
        }
      }
    }
    if (inferredKeys.length >= 1) {
      routeIssue(
        warn(
          `variant set '${setName}': componentPropertyDefinitions missing; inferred axes from child names: [${inferredKeys.join(', ')}]`,
          { componentName: setName },
        ),
        log,
      )
      // WR-05 (08.2-REVIEW): inferred-axes-from-child-names branch — lowercase
      // BOTH `name` and `axisKey`. Designers typing mixed-casing across siblings
      // (`'Variant=Primary, size=md'` vs `'variant=Primary, size=md'`) would
      // otherwise produce an axis whose `axisKey` matches only the first
      // sibling's casing; siblings using different casing fall through to the
      // legacy `figmaName.indexOf('=')` fallback and may pull values from the
      // wrong axis. Lowercasing the axisKey here pairs with the case-insensitive
      // comparison in `extractAxisValueFromFigmaName` so all sibling casings
      // resolve consistently.
      return {
        axes: inferredKeys.map(key => ({ name: key.toLowerCase(), axisKey: key.toLowerCase() })),
      }
    }
    // No k=v segments in any child — single-element fallback.
    return { axes: [{ name: 'variant', axisKey: 'variant' }] }
  }
  // Map every VARIANT entry to an AxisDescriptor in cpd insertion order. No
  // warn for the multi-axis case — it's the normal shape now.
  const axes: AxisDescriptor[] = variantEntries.map(([name, def]) => {
    // D8-05: VARIANT defaults are always string-valued in the Figma OpenAPI
    // contract (variant option names are strings). Coerce-to-string would
    // mask the type-mismatch warn case downstream; preserve undefined for
    // the post-mutation validator to drive the "omit + warn" branch.
    const rawDefault = def?.defaultValue
    return {
      name: name.toLowerCase(),
      axisKey: name,
      defaultValue: typeof rawDefault === 'string' ? rawDefault : undefined,
    }
  })
  return { axes }
}

/**
 * Parse a Figma variant-child name into the value for a given axis key.
 *
 * Single-axis: `'Tone=Primary'` + axisKey `'Tone'` → `'Primary'`.
 * Multi-axis:  `'Tone=Primary, Size=md'` + axisKey `'Size'` → `'md'`.
 *
 * If the axis key is not present in the name, fall back to a per-axis
 * distinct sentinel (`<unknown:{axisKey}>`) so dedup keeps siblings
 * separate even on malformed Figma names. WR-06 (08.2-REVIEW): the prior
 * fallback returned the same string (`figmaName.slice(eq + 1)` or
 * `figmaName` verbatim) for EVERY axis — multi-axis sets with malformed
 * child names would collapse all axes' values to the same string and the
 * merged matrix would be meaningless. The per-axis sentinel preserves
 * dedup correctness; downstream emitters will surface the
 * `<unknown:{axisKey}>` value in the variant matrix so the operator
 * notices the failed axis-value derivation.
 */
function extractAxisValueFromFigmaName(figmaName: string, axisKey: string): string {
  // WR-05 (08.2-REVIEW): match the segment key case-insensitively so the
  // inferred-axes branch (which lowercases axisKey) still matches sibling
  // names that preserve the designer-typed original casing
  // (`'Variant=Primary'` vs lowercased axisKey `'variant'`). The cpd-present
  // branch supplies authoritative axisKeys from Figma — those still match
  // exactly because Figma's cpd keys are stable across siblings.
  const lcAxisKey = axisKey.toLowerCase()
  const segments = figmaName.split(',').map(s => s.trim())
  for (const seg of segments) {
    const eq = seg.indexOf('=')
    if (eq === -1)
      continue
    const key = seg.slice(0, eq).trim()
    if (key.toLowerCase() === lcAxisKey)
      return seg.slice(eq + 1).trim()
  }
  // WR-06 (08.2-REVIEW): per-axis distinct sentinel preserves dedup
  // correctness even on malformed child names. The legacy
  // `figmaName.slice(eq + 1)` / `figmaName` fallbacks returned the same
  // string for EVERY axis, so a 3-axis set with a malformed `'Default'`
  // child name would produce
  // `[{values:['Default']},{values:['Default']},{values:['Default']}]` —
  // clearly wrong. The sentinel per-axis keys preserve the row count so the
  // matrix's structural shape stays meaningful; the operator sees the
  // `<unknown:{axisKey}>` placeholder in the rendered Variants table.
  return `<unknown:${axisKey}>`
}

/**
 * Apply each axis's figma `componentPropertyDefinitions.<axis>.defaultValue`
 * onto the merged Component's `variants.axes[i].default` (D8-05,
 * post-mutation pattern per RESEARCH.md Pitfall 6; 260515-cfa Task 3 —
 * extended to all axes).
 *
 * Iterates `axes` and validates per-axis independently:
 *   - If `axes[i].defaultValue` is absent: omit `default` and emit warn.
 *   - If `axes[i].defaultValue` is present but NOT in `mergedAxis.values`:
 *     omit `default` and emit warn referencing the invalid value.
 *   - If `axes[i].defaultValue` is present AND in `mergedAxis.values`: assign.
 *
 * Per D8-05 there is NO first-value-synthesis fallback — absent / invalid
 * defaults stay absent so downstream emitters can render the "no default"
 * surface honestly.
 *
 * Positional index matching: relies on `mergedAxes[i].name === axes[i].name`
 * (the helper produces axes in the same order as `opts.into.axes`, and
 * `pickVariantAxis` returns axes in cpd insertion order). Both orders
 * match by construction.
 *
 * This post-mutation site is the chosen pattern (over extending
 * `groupVariantsHelper`'s signature in `@designspec/core`) because the
 * helper is consumed by Phase 3's pipeline `Transform` registry, and adding
 * a per-axis-default parameter would force every caller — including ones
 * that have no concept of "axis default" — to thread the extra parameter
 * through. The figma-side post-mutation is single-package, additive, and
 * preserves the public-surface drift test for `@designspec/core`.
 */
function applyAxisDefaults(
  components: Component[],
  setName: string,
  axes: AxisDescriptor[],
  log: Logger,
): void {
  // WR-03 (08.2-REVIEW): look up by deterministic id (matching
  // `groupVariantsHelper`'s slugify formula); name lookups are unsafe when
  // multiple components share a normalized name across the IR.
  const merged = components.find(c => c.id === mergedComponentId(setName))
  if (!merged || !merged.variants || merged.variants.axes.length === 0) {
    // No merged Component (e.g. fewer than 2 variant siblings — helper returned
    // unchanged IR + info Issue) or no axes to mutate. Nothing to do.
    return
  }
  for (let i = 0; i < axes.length; i++) {
    const spec = axes[i]!
    const mergedAxis = merged.variants.axes[i]
    if (!mergedAxis)
      continue
    if (spec.defaultValue === undefined) {
      routeIssue(
        warn(
          `variant set '${setName}': source defaultValue is missing on axis '${mergedAxis.name}'; omitting default`,
          { componentName: setName },
        ),
        log,
      )
      continue
    }
    if (!mergedAxis.values.includes(spec.defaultValue)) {
      routeIssue(
        warn(
          `variant axis '${mergedAxis.name}' on '${setName}': source defaultValue '${spec.defaultValue}' is not one of [${mergedAxis.values.join(', ')}]; omitting default`,
          { componentName: setName },
        ),
        log,
      )
      continue
    }
    // Valid — set the per-axis default. This mutates the merged Component
    // in place; the IR is re-assembled in Step 7 from the same `components`
    // array.
    mergedAxis.default = spec.defaultValue
  }
}

/**
 * Route an `Omit<Issue, 'source'>` through `ctx.log` at the appropriate
 * severity. The figma adapter is the boundary that stamps `source: 'source'`
 * (D4-29) — this routing is the implicit-stamp channel.
 *
 * `IssueLocation` is a flat object of optional strings, so casting to
 * `Record<string, unknown>` to satisfy `Logger.meta`'s shape is safe.
 */
function routeIssue(issue: Omit<Issue, 'source'>, log: Logger): void {
  const meta = issue.location as Record<string, unknown> | undefined
  if (issue.severity === 'warn') {
    if (meta)
      log.warn(issue.message, meta)
    else log.warn(issue.message)
    return
  }
  if (issue.severity === 'error') {
    if (meta)
      log.error(issue.message, meta)
    else log.error(issue.message)
    return
  }
  // info
  if (meta)
    log.info(issue.message, meta)
  else log.info(issue.message)
}

/**
 * Build a transient IR shell so `groupVariantsHelper` can do its work. The
 * caller (Step 6) immediately replaces `components` with the helper's output;
 * `pulledAt` is the empty string here because the final value is stamped in
 * Step 7 — the shell is never observed externally.
 */
function irShell(
  collections: TokenCollection[],
  components: Component[],
  input: DefaultNormalizerInput,
): Ir {
  return {
    source: {
      fileId: input.fileId,
      fileName: input.file.name,
      fileVersion: input.file.version,
      pulledAt: '',
      designspecVersion: DESIGNSPEC_VERSION,
    },
    tokens: collections,
    components,
  }
}
