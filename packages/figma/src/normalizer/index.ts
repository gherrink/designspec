import type { Component, Ir, Issue, Logger, TokenCollection } from '@designspec/core'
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
 *   3. extractComponentNodes(file.document) → list of {node, parentSetKey?}
 *   4. buildComponentKeyToName(file) → Map<componentKey, name> (Pass 1)
 *   5. Per-component normalization via normalizeComponent
 *   6. For each COMPONENT_SET, groupVariantsHelper with parentSetKey predicate
 *   7. Set Ir.source.pulledAt to a fresh ISO timestamp (D2-24 — emitters strip)
 *
 * Multi-axis variant sets (Open Question 2 RESOLVED in 04-RESEARCH.md):
 *   - One VARIANT property → use as axis.
 *   - Two-or-more VARIANT properties → emit `warn` Issue + use the FIRST
 *     VARIANT property only; the secondary axes are surfaced as plain notes
 *     on the merged Component (placeholder until v1.x ships multi-axis).
 */

/** Pinned designspec schema version surfaced on every IR via `source.designspecVersion`. */
const DESIGNSPEC_VERSION = '0.3.0'

export interface DefaultNormalizerInput {
  file: GetFileResponse
  variables: GetLocalVariablesResponse
  fileId: string
}

export function defaultNormalizer(
  input: DefaultNormalizerInput,
  log: Logger,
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
    const { component, issues } = normalizeComponent(
      e.node,
      e.parentSetKey,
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
    const { axisName, axisKey, secondaryAxisNames, primaryDefaultValue } = pickVariantAxis(setNode, setName, log)

    const { ir: nextIr, issues } = groupVariantsHelper(
      irShell(collections, components, input),
      {
        match: c => componentToParentSet.get(c.source.figmaKey) === setKey,
        into: {
          name: setName,
          axis: axisName,
          // Extract this axis's value from the Figma child name. The child
          // name is shaped `'Tone=Primary, Size=md'` for multi-axis sets;
          // pull out the segment whose key matches our chosen axis. Single-
          // axis sets reduce to the simple `'Tone=Primary'` → 'Primary' path.
          valueFromName: c => extractAxisValueFromFigmaName(c.source.figmaName, axisKey),
        },
      },
    )
    for (const i of issues) routeIssue(i, log)
    components = nextIr.components

    // Multi-axis: surface secondary axes on the merged Component's `notes`
    // until v1.x ships true multi-axis grouping (Open Question 2 / Deferred).
    if (secondaryAxisNames.length > 0) {
      const note = `Multi-axis variant set; secondary axes flattened into notes (v1 single-axis): ${secondaryAxisNames.join(', ')}`
      const merged = components.find(c => c.name === setName)
      if (merged && !merged.notes.includes(note)) {
        merged.notes.push(note)
      }
    }

    // D8-05 (post-mutation per RESEARCH.md Pitfall 6): thread the primary
    // axis's `defaultValue` into the merged Component's `variants.axes[0].default`.
    //
    //   - If Figma supplied a string AND it appears in axes[0].values: assign.
    //   - Otherwise: omit `default` AND emit a warn Issue. No first-value
    //     synthesis (D8-05 explicit prohibition).
    //
    // The validation reads the post-merge `axes[0].values` (which is what the
    // helper synthesized from variant-sibling Figma names) so the check
    // catches drift between the property-definition `variantOptions` and the
    // child names that actually shipped (Figma's variant-set metadata can
    // disagree with the property def in degenerate fixtures).
    applyAxisDefault(components, setName, primaryDefaultValue, log)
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
 * Pick the variant axis from a COMPONENT_SET's `componentPropertyDefinitions`.
 *
 * - Zero VARIANT entries → fall back to a generic axis named `'variant'`.
 * - Exactly one → return its name as both axis and key.
 * - Two-or-more → emit `warn` Issue (Open Question 2 RESOLVED) and pick the
 *   FIRST in iteration order; the rest are surfaced via `secondaryAxisNames`
 *   for the caller to attach to the merged Component's `notes`.
 *
 * Also surfaces the raw `defaultValue` of the primary VARIANT property
 * definition (D8-05). The caller validates and post-mutates the merged
 * Component's `variants.axes[0].default` per RESEARCH.md Pitfall 6 — the
 * post-mutation pattern keeps `groupVariantsHelper`'s signature in
 * `@designspec/core` unchanged (zero cross-package surface drift). When the
 * primary VARIANT entry is absent (the `variantEntries.length === 0`
 * fallback), `primaryDefaultValue` is undefined.
 */
function pickVariantAxis(
  setNode: FigmaComponentNode,
  setName: string,
  log: Logger,
): {
  axisName: string
  axisKey: string
  secondaryAxisNames: string[]
  primaryDefaultValue: string | undefined
} {
  const cpd = setNode.componentPropertyDefinitions ?? {}
  const variantEntries = Object.entries(cpd).filter(([, def]) => def.type === 'VARIANT')
  if (variantEntries.length === 0) {
    // Attempt to infer axes from COMPONENT child names (Bug 2 fix).
    // When componentPropertyDefinitions has no VARIANT entries but the children carry
    // multi-segment `k=v, k=v` names, we extract the ordered set of axis keys from
    // those names (first-seen-across-all-children order, left-to-right per child).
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
      const primaryKey = inferredKeys[0]!
      const secondary = inferredKeys.slice(1)
      routeIssue(
        warn(
          `variant set '${setName}': componentPropertyDefinitions missing; inferred axes from child names: [${inferredKeys.join(', ')}]`,
          { componentName: setName },
        ),
        log,
      )
      return {
        axisName: primaryKey.toLowerCase(),
        axisKey: primaryKey,
        secondaryAxisNames: secondary,
        primaryDefaultValue: undefined,
      }
    }
    // No k=v segments in any child — fall through to legacy single-axis stub.
    return {
      axisName: 'variant',
      axisKey: 'variant',
      secondaryAxisNames: [],
      primaryDefaultValue: undefined,
    }
  }
  const [primaryName, primaryDef] = variantEntries[0]!
  const primary = primaryName.toLowerCase()
  const secondary = variantEntries.slice(1).map(([n]) => n)
  if (secondary.length > 0) {
    routeIssue(
      warn(
        `multi-axis variant set '${setName}' grouped on axis '${primary}' only; secondary axes (${secondary.join(', ')}) flattened into notes`,
        { componentName: setName },
      ),
      log,
    )
  }
  // D8-05: VARIANT defaults are always string-valued in the Figma OpenAPI
  // contract (variant option names are strings). Coerce-to-string would mask
  // the type-mismatch warn case downstream; preserve undefined for the
  // post-mutation validator to drive the "omit + warn" branch.
  const rawDefault = primaryDef?.defaultValue
  const primaryDefaultValue = typeof rawDefault === 'string' ? rawDefault : undefined
  return {
    axisName: primary,
    axisKey: primaryName,
    secondaryAxisNames: secondary,
    primaryDefaultValue,
  }
}

/**
 * Parse a Figma variant-child name into the value for a given axis key.
 *
 * Single-axis: `'Tone=Primary'` + axisKey `'Tone'` → `'Primary'`.
 * Multi-axis:  `'Tone=Primary, Size=md'` + axisKey `'Size'` → `'md'`.
 *
 * If the axis key is not present in the name, the entire name (sanitized)
 * falls through — better to feed the helper a stable string than an empty
 * one, which would collapse axis values across siblings.
 */
function extractAxisValueFromFigmaName(figmaName: string, axisKey: string): string {
  const segments = figmaName.split(',').map(s => s.trim())
  for (const seg of segments) {
    const eq = seg.indexOf('=')
    if (eq === -1)
      continue
    const key = seg.slice(0, eq).trim()
    if (key === axisKey)
      return seg.slice(eq + 1).trim()
  }
  // Fallback: legacy single-axis form without the matching key — strip up to
  // the first `=` to preserve the historical `'Tone=Primary'` → 'Primary' shape.
  const eq = figmaName.indexOf('=')
  if (eq !== -1)
    return figmaName.slice(eq + 1).trim()
  return figmaName
}

/**
 * Apply the figma `componentPropertyDefinitions.<axis>.defaultValue` onto
 * the merged Component's `variants.axes[0].default` (D8-05, post-mutation
 * pattern per RESEARCH.md Pitfall 6).
 *
 * Validation rules:
 *   - If `defaultValue` is absent (undefined): omit `default` and emit warn.
 *   - If `defaultValue` is present but NOT in `axes[0].values`: omit `default`
 *     and emit warn referencing the invalid value (so users can diagnose
 *     drift between Figma's property def and child names).
 *   - If `defaultValue` is present AND in `axes[0].values`: assign.
 *
 * Per D8-05 there is NO first-value-synthesis fallback — absent / invalid
 * defaults stay absent so downstream emitters (Phase 8 Plan 03+) can render
 * the "no default" surface honestly.
 *
 * This post-mutation site is the chosen pattern (over extending
 * `groupVariantsHelper`'s signature in `@designspec/core`) because the
 * helper is consumed by Phase 3's pipeline `Transform` registry, and adding
 * a per-axis-default parameter would force every caller — including ones
 * that have no concept of "axis default" — to thread the extra parameter
 * through. The figma-side post-mutation is single-package, additive, and
 * preserves the public-surface drift test for `@designspec/core`.
 */
function applyAxisDefault(
  components: Component[],
  setName: string,
  primaryDefaultValue: string | undefined,
  log: Logger,
): void {
  const merged = components.find(c => c.name === setName)
  if (!merged || !merged.variants || merged.variants.axes.length === 0) {
    // No merged Component (e.g. fewer than 2 variant siblings — helper returned
    // unchanged IR + info Issue) or no axes to mutate. Nothing to do.
    return
  }
  const primaryAxis = merged.variants.axes[0]!
  if (primaryDefaultValue === undefined) {
    routeIssue(
      warn(
        `variant set '${setName}': source defaultValue is missing on the primary axis '${primaryAxis.name}'; omitting default`,
        { componentName: setName },
      ),
      log,
    )
    return
  }
  if (!primaryAxis.values.includes(primaryDefaultValue)) {
    routeIssue(
      warn(
        `variant axis '${primaryAxis.name}' on '${setName}': source defaultValue '${primaryDefaultValue}' is not one of [${primaryAxis.values.join(', ')}]; omitting default`,
        { componentName: setName },
      ),
      log,
    )
    return
  }
  // Valid — set the per-axis default. This mutates the merged Component in
  // place; the IR is then re-assembled in Step 7 from the same `components`
  // array.
  primaryAxis.default = primaryDefaultValue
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
