# designspec — Planning Documents

Working name: **designspec** (verify npm/GitHub availability before committing).

This folder contains the planning artifacts for `designspec`, a CLI and a set of supporting packages that pull component and token information from a design source (Figma in v1; the architecture is source-agnostic), run it through a configurable transform pipeline, and emit structured specification documents that AI coding agents and developers consume.

## Architecture in one diagram

```
[ design source ]  ──>  [ core IR + pipeline ]  ──>  [ emitters ]
   e.g. @designspec/figma     @designspec/core      e.g. @designspec/mdx
                                                         @designspec/style-dictionary

                          orchestrated by `designspec` (the CLI)
```

`@designspec/core` defines the IR and the source/emitter interfaces. Adapter packages implement them. The CLI bundles the v1 defaults so users get a single install (`pnpm add -D designspec`).

## Reading order

1. [`vision.md`](./vision.md) — what this is and why it exists. Read first.
2. [`prd.md`](./prd.md) — product requirements: users, scenarios, functional and non-functional requirements.
3. [`v1-scope.md`](./v1-scope.md) — what is in and out of v1, with acceptance criteria.
4. [`technical-spec.md`](./technical-spec.md) — architecture, data flow, IR schema, MDX output format, CLI surface.
5. [`adr/`](./adr) — architecture decision records explaining each significant choice. ADR-0007 covers the multi-package split and is worth reading alongside the technical spec.
6. [`backlog.md`](./backlog.md) — epics and stories ready for execution.

## User-facing documentation

For users adopting designspec in a project:

1. [`mdx-format.md`](./mdx-format.md) — MDX output format reference (frontmatter, body, delimiters).
2. [`configuration.md`](./configuration.md) — `designspec.config.ts` shape and field reference.
3. [`designer-guidelines.md`](./designer-guidelines.md) — what Figma files need to look like to produce useful specs.
4. [`transforms.md`](./transforms.md) — writing pipeline transforms.

The planning-canon reading-order above stays canonical for contributors; the four docs here are the user-facing surface.

## Status

Draft, planning complete. All open questions raised during planning are resolved (see the PRD's *Resolved Decisions* section and the technical spec's *Resolved Technical Questions* section). Net-new questions arising during implementation should be raised as ADRs or as issues against the relevant document, not appended inline.

## Audience

These documents are written to be readable by both humans and AI coding agents. Stories in the backlog reference the technical spec; the technical spec references ADRs; ADRs reference the vision. Anyone (or anything) executing a story should follow those links to ground its work.
