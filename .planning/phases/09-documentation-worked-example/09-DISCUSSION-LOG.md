# Phase 9: Documentation & worked example - Discussion Log (Assumptions Mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in `09-CONTEXT.md` — this log preserves the analysis.

**Date:** 2026-05-19
**Phase:** 09-documentation-worked-example
**Mode:** assumptions
**Areas analyzed:** Worked Example Shape, Documentation Surface, MDX Format Reference, Configuration Reference + Designer Guidelines + AI-Agent Story

## Assumptions Presented

### Worked Example Shape & Self-Containment
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `examples/basic/` ships as a runnable mini-project re-using the `sandbox/smoketest/` Figma file (`X6wuTjbokuvMkyHJn53kRw`), commits the full generated `.designspec/` tree so readers inspect every artifact without a Figma account. | Likely | `sandbox/smoketest/.designspec/specs/` has 70+ current-format MDX files; `packages/cli/README.md:171` already promises `examples/basic/`; Phase 8.1 `init` asks commit-artifacts-to-git. |

### Documentation Surface Layout
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Four NEW `docs/` files (`mdx-format.md`, `configuration.md`, `designer-guidelines.md`, `transforms.md`) + root `README.md` rewrite + extend `docs/README.md` + expand `packages/figma-plugin/README.md`. `packages/cli/README.md` stays canonical for CLI commands. | Likely | `README.md` 40 lines and says "v1 not shippable"; `docs/v1-scope.md:74-79` lists docs as discrete bullets; `packages/cli/README.md:38-97` has full command coverage. |

### MDX Format Reference — Anchored to Current Contract
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `docs/mdx-format.md` hand-authored, anchored to ADR-0008 (superseded parts marked) + ADR-0010 + ADR-0012. Annotated example = `sandbox/smoketest/.designspec/specs/button.mdx`. Legacy `docs/examples/component-spec.mdx` and `docs/examples/designspec.config.ts` REPLACED. | Confident | `docs/examples/component-spec.mdx:7-22` uses dropped frontmatter shape (ADR-0012 D12-01); `docs/examples/designspec.config.ts` missing Phase 8.1 `source:` block; ADR-0008 carries supersession markers. |

### Configuration Reference, Designer Guidelines & AI-Agent Story
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `docs/configuration.md` hand-authored (defineConfig + source/emitters + four transforms, using `sandbox/smoketest/designspec.config.ts` as concrete example). `docs/designer-guidelines.md` covers native Slots, `boundVariables` required, naming conventions. AI-agent story = surface `AGENT.md` prominently in README + worked-example walkthrough, NO separate `docs/ai-agents.md`. | Likely | `packages/cli/src/templates/designspec.config.template.ts:64-92` is live config-shape source; `AGENT.md.template.ts:16-63` is self-contained; `docs/v1-scope.md:32-35` already defines designer hygiene rules. |

## Corrections Made

### Worked Example Shape & Self-Containment
- **Original assumption:** `examples/basic/` ships as a runnable mini-project reusing the `sandbox/smoketest/` Figma file, commits the generated `.designspec/` tree so readers can inspect everything without a Figma account.
- **User correction:** The `sandbox/smoketest/` directory pulls from a real undisclosed client Figma file and cannot be republished as a documentation example. The worked-example deliverable is **deferred to a post-v1 follow-up phase**; Phase 9 ships docs-only. v1 acceptance criterion #5 is consequently deferred.
- **Reason:** "Do not take the figma file we have in [smoketest]. Take it as example how the output looks like. We can not use what is inside there! If you want an real example we first need to create one and we may delay this. The smoketest is a real project currently nobody knows about."

### MDX Format Reference / Configuration Reference — Example Source
- **Original assumption (D-07 / D-12 / D-14 implied):** Concrete example MDX = `sandbox/smoketest/.designspec/specs/button.mdx`; concrete config example = `sandbox/smoketest/designspec.config.ts`.
- **User correction:** Use only **public test fixtures** at `packages/mdx/tests/fixtures/mdx/*.mdx` (7 committed files: avatar, single-button, single-button-without-notes, distribution-card, section-dark-cta-card, header-mobile, empty-component). These are version-controlled, regenerated with the emitter, and free of any private content. Canonical config example switches from smoketest's config to `packages/cli/src/templates/designspec.config.template.ts` (the file `designspec init` scaffolds).
- **Reason:** Same — smoketest content is private.

## Auto-Resolved

(Not applicable — no `--auto` flag; no Unclear assumptions.)

## External Research

(Not performed — analyzer reported "Needs External Research: None required. The codebase + planning canon are self-sufficient for this docs phase.")
