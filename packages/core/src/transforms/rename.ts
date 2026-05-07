import type { Transform } from '../pipeline/types.ts'
import { warn } from '../interfaces/issue.js'
import { mapComponents, mapTokens } from '../ir/helpers.js'

/**
 * Options for `rename`.
 *
 * Per D3-14:
 * - `components(name)` operates on `Component.name`. Returning the same string = no-op for that entry.
 * - `tokens(path)` operates on `TokenVariable.name` (dot-path).
 */
export interface RenameOpts {
  components?: (name: string) => string
  tokens?: (path: string) => string
}

/**
 * Rename components and tokens, updating IR-internal references in the same pass.
 *
 * Per D3-15: when components are renamed, `Prop.allowedComponents` (instanceSwap)
 * and `Slot.preferredComponents` are rewritten using the same component map.
 *
 * Per D3-16: when tokens are renamed, every component's `tokensUsed[].tokenName`
 * is rewritten. `TokenValue.alias.ref` is NOT rewritten — it references
 * `TokenVariable.id`, not `name` (inline comment at `src/ir/types.ts:65`).
 *
 * Per D3-17: each mapper is called ONCE per entry (built into Map lookup) so
 * non-idempotent mappers behave correctly. If two distinct old names map to
 * the same new name, a `warn` Issue is emitted but the rename is still applied
 * (last-writer-wins is too surprising — collisions belong in user mapper logic).
 *
 * Per D3-18: pre-existing dangling refs in `Prop.allowedComponents` are left
 * untouched. Cleanup is `filter`'s responsibility.
 */
export function rename(opts: RenameOpts): Transform {
  return (ir, ctx) => {
    // 1. Build component-name lookup. Run mapper once per name; only record changes.
    const componentMap = new Map<string, string>()
    if (opts.components) {
      for (const c of ir.components) {
        const next = opts.components(c.name)
        if (next !== c.name)
          componentMap.set(c.name, next)
      }
    }
    // 2. Detect collisions (D3-17). Two distinct old names → same new name.
    if (componentMap.size > 0) {
      const newToOld = new Map<string, string[]>()
      for (const [oldN, newN] of componentMap) {
        const list = newToOld.get(newN) ?? []
        list.push(oldN)
        newToOld.set(newN, list)
      }
      const collisions: string[] = []
      for (const [newN, olds] of newToOld) {
        if (olds.length > 1)
          collisions.push(newN)
      }
      collisions.sort()
      for (const newN of collisions) {
        const olds = newToOld.get(newN)!.slice().sort()
        ctx.report(warn(`rename: components ${olds.map(n => `'${n}'`).join(' and ')} both map to '${newN}'`))
      }
    }

    // 3. Build token-name lookup. Run mapper once per name; only record changes.
    const tokenMap = new Map<string, string>()
    if (opts.tokens) {
      for (const collection of ir.tokens) {
        for (const v of collection.variables) {
          const next = opts.tokens(v.name)
          if (next !== v.name)
            tokenMap.set(v.name, next)
        }
      }
    }

    // 3a. Detect token-name collisions (D3-17). Two distinct old names → same new name.
    if (tokenMap.size > 0) {
      const tokenNewToOld = new Map<string, string[]>()
      for (const [oldN, newN] of tokenMap) {
        const list = tokenNewToOld.get(newN) ?? []
        list.push(oldN)
        tokenNewToOld.set(newN, list)
      }
      const tokenCollisions: string[] = []
      for (const [newN, olds] of tokenNewToOld) {
        if (olds.length > 1)
          tokenCollisions.push(newN)
      }
      tokenCollisions.sort()
      for (const newN of tokenCollisions) {
        const olds = tokenNewToOld.get(newN)!.slice().sort()
        ctx.report(warn(`rename: tokens ${olds.map(n => `'${n}'`).join(' and ')} both map to '${newN}'`))
      }
    }

    // 4. Walk components: rewrite name + ref arrays via componentMap; rewrite tokensUsed via tokenMap.
    let next = ir
    if (componentMap.size > 0 || tokenMap.size > 0) {
      next = mapComponents(next, (c) => {
        const newName = componentMap.get(c.name) ?? c.name
        const nameChanged = newName !== c.name
        let propsChanged = false
        let slotsChanged = false
        let tokensUsedChanged = false

        const newProps = componentMap.size > 0
          ? c.props.map((p) => {
              if (p.kind !== 'instanceSwap')
                return p
              const filtered = p.allowedComponents.map(n => componentMap.get(n) ?? n)
              const changed = filtered.some((n, i) => n !== p.allowedComponents[i])
              if (changed)
                propsChanged = true
              return changed ? { ...p, allowedComponents: filtered } : p
            })
          : c.props

        const newSlots = componentMap.size > 0
          ? c.slots.map((s) => {
              const filtered = s.preferredComponents.map(n => componentMap.get(n) ?? n)
              const changed = filtered.some((n, i) => n !== s.preferredComponents[i])
              if (changed)
                slotsChanged = true
              return changed ? { ...s, preferredComponents: filtered } : s
            })
          : c.slots

        const newTokensUsed = tokenMap.size > 0
          ? c.tokensUsed.map((tu) => {
              const renamed = tokenMap.get(tu.tokenName) ?? tu.tokenName
              if (renamed === tu.tokenName)
                return tu
              tokensUsedChanged = true
              return { ...tu, tokenName: renamed }
            })
          : c.tokensUsed

        if (!nameChanged && !propsChanged && !slotsChanged && !tokensUsedChanged)
          return c
        return {
          ...c,
          ...(nameChanged ? { name: newName } : {}),
          ...(propsChanged ? { props: newProps } : {}),
          ...(slotsChanged ? { slots: newSlots } : {}),
          ...(tokensUsedChanged ? { tokensUsed: newTokensUsed } : {}),
        }
      })
    }

    // 5. Walk tokens: rewrite TokenVariable.name via tokenMap. Aliases NOT rewritten (D3-16).
    if (tokenMap.size > 0) {
      next = mapTokens(next, (v) => {
        const newName = tokenMap.get(v.name) ?? v.name
        if (newName === v.name)
          return v
        return { ...v, name: newName }
      })
    }

    return next
  }
}
