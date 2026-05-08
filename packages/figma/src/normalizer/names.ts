/**
 * Pure name-normalization utilities.
 *
 * Per D4-16: `sanitizeSlotName` strips Figma's internal `#0:N` disambiguator
 * suffix from SLOT property names (e.g. `'content#0:1'` → `'content'`).
 *
 * Per D4-09 step 5 + Open Question 5: `normalizeComponentName` strips trailing
 * variant-value annotations (`'Tone=Primary'` → `'Tone'`). Other forms (e.g.
 * `'Btn/Primary'` → `'Button'`) are USER-side rename transforms — the default
 * normalizer leaves them alone. Per `packages/core/src/ir/types.ts:55-74`, the
 * IR documents `Component.name` as "normalized PascalCase" but the figma
 * adapter does NOT enforce PascalCase here — Figma's component naming is the
 * canonical input; users transform with `transforms.rename` if they want a
 * different scheme.
 */

/**
 * Strip trailing `#N:M` (where N and M are integers) — Figma's internal
 * SLOT-name disambiguator (D4-16). Applied ONLY to the trailing suffix; mid-
 * string `#` tokens are preserved.
 */
export function sanitizeSlotName(rawName: string): string {
  return rawName.replace(/#\d+:\d+$/, '')
}

/**
 * Strip trailing `=…` (the variant-value annotation Figma uses for
 * COMPONENT_SET children, e.g. `'Tone=Primary'`). The first `=` and
 * everything after it are removed. Component names without `=` pass
 * through unchanged.
 */
export function normalizeComponentName(figmaName: string): string {
  const eq = figmaName.indexOf('=')
  if (eq === -1)
    return figmaName
  return figmaName.slice(0, eq)
}
