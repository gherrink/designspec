# ADR-0003: One-way sync only (Figma → spec → code)

**Status:** Accepted
**Date:** 2026-05-06

## Context

Tools that synchronize design and code can be one-way (design → code or code → design) or two-way. Two-way sync sounds appealing because it promises a single source of truth maintained from either side, but in practice it is a tarpit: every conflict requires a resolution policy, every property needs round-trip mappings, and the system's complexity grows multiplicatively with each new field.

`designspec` exists to translate design intent into a spec for code work. The user explicitly framed the project as "design to code, not code to design."

## Options Considered

1. **One-way: Figma → spec.** The simple model. Code changes never propagate back to Figma.
2. **Two-way sync.** Both sides can change, the tool reconciles. Massive complexity.
3. **One-way with drift detection.** Figma is the source of truth; the tool detects when generated specs have been edited locally and warns or refuses to overwrite.

## Decision

**One-way sync, Figma → spec → code.** The CLI overwrites generated portions of spec files unconditionally. Drift detection is deferred to a future version.

To allow some user customization of MDX files without losing it on regeneration, the body has a delimited "generated reference" section bounded by HTML comments. Content outside the delimiters is preserved across regenerations.

## Consequences

### Positive

- Implementation is dramatically simpler. No conflict resolution, no merge logic, no Figma write API usage.
- Mental model is clear: Figma is canonical for the spec; spec is canonical for code work.
- Aligns with how design teams already work: changes happen in Figma, get reviewed in Figma, ship out from Figma.
- We do not need to deal with the Figma write API, its rate limits, its permissions model, or the political question of who can change what.

### Negative

- Developers cannot improve a spec from the code side and have it propagate. They can only edit prose outside the delimiters or feed changes back to designers.
- If a developer discovers a missing slot or wrong variant, fixing it requires going back to Figma. Documented in the README as a feature, not a bug.
- The "preserved content outside delimiters" pattern is brittle: a designer can rename a component, the file gets renamed on disk, and preserved prose is orphaned. Mitigation: name files by component name, log warnings on rename, document the limitation.

### Neutral

- This decision can be revisited if there is real demand for code-side authoring, but a future "two-way" mode would be additive, not a rewrite. v1 commits to one-way without precluding evolution.

## References

- Vision: principle "Design is the source of truth, code is not."
