# Vision

`designspec` exists because design intent is lost in translation. Designers express component structure, variants, and tokens in Figma. Developers re-express them in code. AI coding agents often repeat that re-expression poorly, because they receive screenshots or raw API dumps rather than structured intent.

`designspec` is a CLI that pulls component and token information from a design source — Figma in v1, with the architecture explicitly designed to accept other sources later — normalizes it through a configurable pipeline, and emits stable, human- and machine-readable specification documents. These specs sit in the project repository and become the input that AI coding agents (and humans) use to create or update component code that matches the project's existing conventions.

The unique value is **not** code generation. Other tools already generate code from Figma, often badly. `designspec` deliberately stops one step earlier: it produces a spec that captures *what* a component is, leaving *how* it is implemented to the agent or developer who knows the project.

## North Star Scenario

A frontend developer pulls the latest Figma changes with one command. They hand the updated specs to their coding agent with a clear instruction. They get a pull request that respects the project's existing patterns, accessibility requirements, and component library — not generic generated code that needs to be rewritten.

## Principles

1. **Design is the source of truth, code is not.** Sync flows in one direction: Figma → spec → code.
2. **Specs describe intent, not implementation.** A spec describes "a card with a title slot, an optional image slot, and three elevation variants." It does not describe "a `<div>` wrapped in a `<section>` with these Tailwind classes."
3. **Configurable, not opinionated about output.** Every project's conventions differ. The pipeline and output paths are user-defined.
4. **Garbage in, garbage out — and we say so.** A messy Figma file produces messy specs. The tool documents the design conventions that make output useful and refuses to paper over structural problems.
5. **Composable functions over plugins.** Transforms are pure functions over an intermediate representation. No plugin loader, no dependency injection container, no lifecycle hooks. The mental model fits in one page.
6. **Source- and emitter-agnostic core.** The intermediate representation knows nothing about Figma or MDX. Sources and emitters are interchangeable adapters. v1 ships one of each (Figma source; MDX + Style Dictionary emitters), but adding more is an additive change, not a redesign.

## Non-Goals

- Generating final, project-ready code from Figma.
- Two-way synchronization (code → Figma).
- Reproducing page or screen layouts.
- Replacing design system documentation tools (Storybook, Zeroheight, Supernova).
- Real-time sync, webhooks, or hosted services. `designspec` is a CLI invoked by a developer or CI job.

## What Success Looks Like

Six months after a v1 release, success means:

- Frontend developers using AI coding agents report measurably less rework on Figma-derived components.
- At least one external project has adopted `designspec` and published their config as a reference.
- The component spec format has stabilized enough to commit to backwards compatibility.
- The token pipeline is essentially "Style Dictionary with a Figma source"; we have not been pulled into reinventing token transformation.

## What Failure Looks Like

- The tool produces output only for "perfect" Figma files and breaks on real ones.
- The MDX spec format is so abstract that agents fill in the wrong details, or so concrete that it is just code.
- Maintenance burden grows because we said yes to bidirectional sync, page layouts, or framework-specific output.
- The project is indistinguishable from Locofy, Anima, or Figma Code Connect.
