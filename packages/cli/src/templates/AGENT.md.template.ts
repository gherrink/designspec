/**
 * Template content for `designspec init` to scaffold `AGENT.md` —
 * a starter prompt for AI coding agents consuming designspec output
 * (Plan 07-03 Task 2, D7-14).
 *
 * Source: authored fresh in Phase 7 per D7-14 (no prior asset). Phase 8
 * may iterate the wording when the worked example at examples/basic/ ships.
 *
 * The intent is to give an agent enough context to:
 *   1. Find the spec files and the change manifest after a `pull`.
 *   2. Translate spec entries to framework-specific code without
 *      mistaking the spec for a renderer/screenshot/code-generator.
 *   3. Localize edits to components flagged `modified`/`renamed` by the
 *      change manifest.
 */
export const AGENT_MD_TEMPLATE = `# AGENT.md — designspec consumer brief

This project uses **designspec** to capture design intent as structured, diff-friendly specs.

## What you have to work with

All designspec output lives under the unified \`./.designspec/\` root — specs, tokens, and the
change manifest are siblings inside it:

- **\`./.designspec/specs/<component>.mdx\`** — one MDX file per top-level component, with frontmatter
  (\`name\`, \`variants\`, \`props\`, \`slots\`, \`tokensUsed\`, \`source\`) plus a delimited
  \`<!-- designspec:reference:start -->\` / \`<!-- designspec:reference:end -->\` body section.
  Edit content **outside** the delimiters; the next \`designspec pull\` overwrites only the
  delimited region.
- **\`./.designspec/tokens/dist/*.css\`** — Style Dictionary output (CSS custom properties by default).
  Re-generated from \`./.designspec/tokens/source/\` on every \`designspec pull\`.
- **\`./.designspec/last-pull.json\`** — change manifest. Lists \`components.{added,removed,renamed,modified}\`
  and \`tokens.{added,removed,renamed,modified}\` keyed by stable Figma id. Use this to
  localize your changes to the components that actually changed.

## Workflow

1. Designer edits Figma; runs \`designspec pull\` (or CI does it).
2. \`./.designspec/last-pull.json\` lists what changed.
3. You read the modified MDX files (frontmatter + reference tables) and translate the
   spec into the project's component framework.
4. You commit the code change alongside the MDX update — same PR.

## What the spec is NOT

- **Not source code.** designspec stops one step before code generation.
- **Not a renderer / not a story / not a screenshot.** The MDX body's reference tables are
  *machine-readable*; the human-authored description above the delimiters is your only
  narrative input.
- **Not framework-specific.** A \`<Button variant="primary" size="lg">\` spec applies equally
  to React, Vue, Web Components.

## When in doubt

- Re-read the modified MDX file.
- Cross-check with \`./.designspec/tokens/dist/*.css\` for the actual token values.
- If a slot says \`hasDefaultContent: true\`, the component renders content even when no
  children are passed — match that behavior.
- If a prop is \`type: instanceSwap\`, expect the prop value to be a component reference
  (typically rendered as a slot in framework-specific code).

Happy specifying.
`
