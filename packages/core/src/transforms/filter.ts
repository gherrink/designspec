import type { Component, Ir, TokenVariable } from '../ir/types.ts'
import type { Transform } from '../pipeline/types.ts'
import { info, warn } from '../interfaces/issue.js'
import { mapComponents } from '../ir/helpers.js'

/**
 * Options for `filter`.
 *
 * Per D3-10:
 * - `components(c) => true` keeps the component; `false` drops it.
 * - `tokens(t) => true` keeps the variable; `false` drops it.
 * - Missing predicate = identity for that branch.
 */
export interface FilterOpts {
  components?: (c: Component) => boolean
  tokens?: (t: TokenVariable) => boolean
}

/**
 * Predicate-based inclusion filter with dangling-reference cleanup.
 *
 * Per D3-11: when components are filtered out, surviving components have their
 * IR-internal references cleaned:
 *   - `Prop.allowedComponents` (instanceSwap) drops dropped names
 *   - `Slot.preferredComponents` drops dropped names
 *   - `tokensUsed[]` drops entries whose tokenName matches a dropped token's name
 *
 * Per D3-12: each cleanup emits an `info` Issue via `ctx.report` so `validate`
 * (Phase 7) can surface them.
 *
 * Per D3-13: when a token is filtered out and another token's `TokenValue.alias.ref`
 * references its `id`, a `warn` Issue is emitted but no auto-fix is applied
 * (auto-fixing would be lossy — see D3-13 rationale).
 *
 * Per D3-27: the implementation routes through `mapComponents` (preserving the
 * unchanged tokens branch by reference when only components changed) and
 * constructs Issues via `info`/`warn` helpers (never an Issue literal).
 */
export function filter(opts: FilterOpts): Transform {
  return (ir, ctx) => {
    // 1. Drop tokens. Use Array.filter + spread on the collection structure
    //    (mapTokens preserves length — wrong shape for removal).
    const droppedTokenNames = new Set<string>()
    const droppedTokenIds = new Set<string>()
    let tokensChanged = false
    const newTokens = opts.tokens
      ? ir.tokens.map((collection) => {
          const kept = collection.variables.filter((v) => {
            const keep = opts.tokens!(v)
            if (!keep) {
              droppedTokenNames.add(v.name)
              droppedTokenIds.add(v.id)
            }
            return keep
          })
          if (kept.length === collection.variables.length)
            return collection // nothing dropped from this collection
          tokensChanged = true
          return { ...collection, variables: kept }
        })
      : ir.tokens

    // 2. Drop components. Same length-changing pattern.
    const droppedComponentNames = new Set<string>()
    let componentsChanged = false
    const newComponents = opts.components
      ? ir.components.filter((c) => {
          const keep = opts.components!(c)
          if (!keep)
            droppedComponentNames.add(c.name)
          return keep
        })
      : ir.components
    if (newComponents.length !== ir.components.length)
      componentsChanged = true

    // 3. Build an intermediate IR (no cleanup yet) — preserve untouched branch by ref.
    let intermediate: Ir = ir
    if (componentsChanged && tokensChanged)
      intermediate = { ...ir, components: newComponents, tokens: newTokens }
    else if (componentsChanged)
      intermediate = { ...ir, components: newComponents }
    else if (tokensChanged)
      intermediate = { ...ir, tokens: newTokens }

    // 4. Cleanup pass: walk the surviving components via mapComponents,
    //    rewriting allowedComponents / preferredComponents / tokensUsed
    //    and emitting `info` Issues for each drop. Sort dropped-name lists
    //    for deterministic Issue ordering (D3-CONTEXT determinism reminder).
    const sortedDroppedComponents = [...droppedComponentNames].sort()
    const sortedDroppedTokens = [...droppedTokenNames].sort()

    const cleaned = (componentsChanged || tokensChanged)
      ? mapComponents(intermediate, (c) => {
          let next = c
          // Cleanup props: instanceSwap.allowedComponents
          if (sortedDroppedComponents.length > 0) {
            let propsChanged = false
            let slotsChanged = false

            const newProps = c.props.map((p) => {
              if (p.kind !== 'instanceSwap')
                return p
              const filtered = p.allowedComponents.filter(name => !droppedComponentNames.has(name))
              if (filtered.length === p.allowedComponents.length)
                return p
              for (const dropped of [...p.allowedComponents].filter(n => droppedComponentNames.has(n)).sort()) {
                ctx.report(info(`filter: dropped reference to '${dropped}' from Prop.allowedComponents on '${c.name}'`, { componentName: c.name }))
              }
              propsChanged = true
              return { ...p, allowedComponents: filtered }
            })
            // Cleanup slots: preferredComponents
            const newSlots = c.slots.map((s) => {
              const filtered = s.preferredComponents.filter(name => !droppedComponentNames.has(name))
              if (filtered.length === s.preferredComponents.length)
                return s
              for (const dropped of [...s.preferredComponents].filter(n => droppedComponentNames.has(n)).sort()) {
                ctx.report(info(`filter: dropped reference to '${dropped}' from Slot.preferredComponents on '${c.name}'`, { componentName: c.name, slotName: s.name }))
              }
              slotsChanged = true
              return { ...s, preferredComponents: filtered }
            })
            if (propsChanged || slotsChanged)
              next = { ...next, props: newProps, slots: newSlots }
          }
          // Cleanup tokensUsed: drop entries whose tokenName matches a dropped token name
          if (sortedDroppedTokens.length > 0) {
            const filteredRefs = next.tokensUsed.filter(tu => !droppedTokenNames.has(tu.tokenName))
            if (filteredRefs.length !== next.tokensUsed.length) {
              for (const dropped of [...next.tokensUsed].map(tu => tu.tokenName).filter(n => droppedTokenNames.has(n)).sort()) {
                ctx.report(info(`filter: dropped tokens-used reference to '${dropped}' on '${c.name}'`, { componentName: c.name, tokenName: dropped }))
              }
              next = { ...next, tokensUsed: filteredRefs }
            }
          }
          return next
        })
      : intermediate

    // 5. Token-alias dangling-ref check (D3-13). Walk surviving tokens, emit warn
    //    when alias.ref points at a dropped token id. Does NOT auto-fix.
    if (sortedDroppedTokens.length > 0) {
      for (const collection of cleaned.tokens) {
        for (const v of collection.variables) {
          for (const [, value] of Object.entries(v.values)) {
            if (value.kind === 'alias' && droppedTokenIds.has(value.ref)) {
              ctx.report(warn(`filter: token alias on '${v.name}' references filtered-out token id '${value.ref}'`, { tokenName: v.name }))
            }
          }
        }
      }
    }

    return cleaned
  }
}
