# designspec

> Keep your design system code, your design tokens, and your component documentation in lockstep with Figma — without leaving your IDE.

`designspec` is a CLI + library set that pulls component metadata and design tokens out of Figma, normalizes them into a stable Intermediate Representation, and emits MDX component documentation and Style-Dictionary-compatible token sources. Designed to fit naturally into AI-coding-assistant workflows so a Figma change becomes a code change with a single CLI run.

## Install

```sh
pnpm add -D designspec
```

Requires Node.js >= 22.

## Quickstart

```sh
export FIGMA_TOKEN=fig_pat_…
pnpm designspec init
pnpm designspec pull
```

`designspec init` writes three files into the current directory: `designspec.config.ts`, `style-dictionary.config.cjs`, and `AGENT.md`. `designspec pull` then fetches Figma, runs your pipeline, and emits MDX (one file per top-level component) under `.designspec/specs/` plus Style Dictionary source JSON under `.designspec/tokens/source/`.

After `init`, hand `AGENT.md` to your AI coding agent alongside the generated specs under `.designspec/specs/`. The agent brief is committed to your repo and travels with the project — it gives the agent enough grounding to act on a spec without re-discovering the format.

## Documentation

- [`docs/vision.md`](docs/vision.md) — Long-form pitch and end-state vision.
- [`docs/prd.md`](docs/prd.md) — Product Requirements Document.
- [`docs/v1-scope.md`](docs/v1-scope.md) — v1 acceptance criteria.
- [`docs/technical-spec.md`](docs/technical-spec.md) — Technical specification.
- [`docs/adr/`](docs/adr/) — Architecture Decision Records.
- [`docs/backlog.md`](docs/backlog.md) — Story-level backlog.

## Packages

This is a pnpm monorepo. The five packages release together (synchronized fixed versioning):

| Package | Purpose |
|---------|---------|
| [`@designspec/core`](packages/core) | Intermediate Representation, adapter / emitter contracts, config surface. |
| [`@designspec/figma`](packages/figma) | Figma source adapter — produces the IR from a Figma file. |
| [`@designspec/mdx`](packages/mdx) | MDX emitter — writes one MDX file per top-level component. |
| [`@designspec/style-dictionary`](packages/style-dictionary) | Style-Dictionary emitter — writes SD source JSON and runs SD against the user's config. |
| [`designspec`](packages/cli) | CLI — orchestrates source + pipeline + emitters end-to-end. |

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for local development setup, workspace conventions, the changesets release workflow, tooling notes, and CI expectations.

By contributing you agree to abide by the [Code of Conduct](CODE_OF_CONDUCT.md) (Contributor Covenant 2.1).

## License

[MIT](LICENSE) © 2026 gherrink
