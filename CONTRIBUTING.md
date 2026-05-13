# Contributing to designspec

Thanks for considering a contribution. This document covers local development, workspace conventions, the changesets release workflow, tooling notes, and CI expectations.

## Local development

### Prerequisites

- Node.js 22 or 24 (active LTS line). The repo's `.nvmrc` pins 22 for fast onboarding; `engines.node: ">=22"` is enforced via `engine-strict=true` in `.npmrc`.
- pnpm 10.33.4 (pinned via the `packageManager` field). Easiest install: `npm install -g pnpm@10.33.4`. Alternatives: `corepack enable` or pnpm's standalone installer (https://pnpm.io/installation).

### First-time setup

```bash
git clone <repo-url> designspec
cd designspec
pnpm install
```

`pnpm install` runs the `prepare` script which installs the `lefthook` git hooks automatically. You should not need to run `lefthook install` manually.

### Common scripts

| Command | Effect |
|---------|--------|
| `pnpm -r build` | Builds every package (tsup → ESM + CJS + `.d.mts` + `.d.cts`). |
| `pnpm -r typecheck` | Runs `tsc --noEmit` per package. |
| `pnpm -r lint` | Runs `eslint .` at the repo root (single flat config). |
| `pnpm -r test` | Runs every package's Vitest suite (excluding live tests). |
| `pnpm test:live` | Runs the Figma live tests (Phase 4+; requires `FIGMA_TOKEN`). |
| `pnpm changeset` | Records a changeset for the next release. |

### Local CLI smoketest

To exercise the `designspec` CLI as a real consumer would (workspace-resolved package, `init` scaffolding, `pull`/`validate` runs), use the `sandbox/smoketest/` workspace member. The `sandbox/` directory is gitignored — local-only.

```bash
# One-time setup (after fresh clone)
mkdir -p sandbox/smoketest
cat > sandbox/smoketest/package.json <<'JSON'
{
  "name": "smoketest",
  "private": true,
  "type": "module",
  "scripts": {
    "ds": "designspec",
    "scaffold": "designspec init",
    "pull": "designspec pull",
    "validate": "designspec validate",
    "rebuild-cli": "pnpm --filter designspec build",
    "clean": "node -e \"import('node:fs').then(fs => ['designspec.config.ts','style-dictionary.config.cjs','AGENT.md','.designspec'].forEach(p => fs.rmSync(p, {recursive:true, force:true})))\""
  },
  "dependencies": { "designspec": "workspace:*" }
}
JSON
pnpm install   # links sandbox/smoketest/node_modules/designspec → packages/cli
```

`sandbox/*` is declared in `pnpm-workspace.yaml`, so `workspace:*` resolves the local CLI.

```bash
cd sandbox/smoketest

pnpm rebuild-cli       # rebuild packages/cli/dist after CLI source changes
pnpm scaffold          # designspec init (writes designspec.config.ts, style-dictionary.config.cjs, AGENT.md)
pnpm pull              # designspec pull (needs FIGMA_TOKEN + FIGMA_FILE_ID)
pnpm validate --json   # designspec validate; flags pass through
pnpm ds --help         # any other subcommand / flag combo
pnpm clean             # remove scaffolded files + .designspec output to re-test init
```

The CLI is symlinked, so source edits require `pnpm rebuild-cli` to take effect.

**Troubleshooting** — if `pnpm install` fails with `lefthook ... core.hooksPath is set locally`, run `git config --unset-all --local core.hooksPath` once. The local override is redundant with the git default; removing it lets `lefthook install` complete cleanly without affecting existing hooks.

## Workspace conventions

- Inter-package dependencies use the `workspace:*` protocol. Changesets rewrites these to exact versions on publish.
- Every package builds with `tsup` and emits ESM + CJS + dual `.d.mts` / `.d.cts` types. The `outExtension` callback in each `tsup.config.ts` is mandatory — without it, tsup emits a single `.d.ts` for both formats, which breaks modern resolvers.
- Each package's `exports` field uses types-first ordering inside every condition block (per the TypeScript handbook). There is no top-level `types` field.
- Tests live in `packages/<name>/tests/` with `*.test.ts` filenames. Each package has at least one smoke test so `pnpm -r test` exits 0 on a fresh checkout.

## Changesets release workflow

This repo releases all five packages together via the `fixed` versioning mode (per ADR-0007). Even when only one package has a changeset, all five bump and publish in lockstep.

```bash
# 1. Make your changes on a feature branch.
# 2. Record a changeset describing user-visible impact:
pnpm changeset
#    Follow the prompts: pick the bump level (patch/minor/major) and write a one-line summary.
# 3. Commit the generated `.changeset/<hash>.md` alongside your code.
# 4. Open a PR. CI runs lint / typecheck / build / test on the matrix.
# 5. Once merged to main, the `changesets/action` workflow opens a "Version Packages" PR that consumes the changeset and bumps versions.
# 6. Merging the version PR triggers the publish step (gated on `NPM_TOKEN`).
```

See `.changeset/README.md` for the canonical changesets documentation.

## Tooling notes

### Linting and formatting

We use [`@antfu/eslint-config`](https://github.com/antfu/eslint-config) as the single source of truth for both linting and code formatting. There is no separate Prettier config — antfu's stylistic rules handle formatting.

**Biome is a future revisit candidate.** As Biome's TypeScript / JSX support matures we may migrate from ESLint + antfu-config to Biome to reduce per-PR lint time. There is no migration scheduled; this note is here so contributors know the choice is intentional and revisitable. Open an issue if you want to discuss.

### Pre-commit hooks

The `lefthook.yml` config runs two pre-commit checks in parallel:
1. `lint-staged` — `eslint --fix` on staged JavaScript / TypeScript files.
2. `pnpm -r typecheck` — full workspace `tsc --noEmit` to catch cross-package type breakage.

There is intentionally no `vitest` hook (too slow per commit; CI catches it) and no `commitlint` hook (changesets handle changelog content; conventional commits are not required).

If a hook is failing for an unrelated reason and you need to bypass it, `git commit --no-verify` is permitted but discouraged. Open an issue describing the false positive so we can fix the rule.

## CI expectations

GitHub Actions runs the matrix on every PR to `main`:

- OS: `ubuntu-latest`, `macos-latest`, `windows-latest`
- Node: 22, 24
- Steps: install (frozen lockfile) → lint → typecheck → build → test

A PR cannot merge until every cell is green. There is no coverage gate in v1 (see ADR-0007 / v1-scope #7 — "every public function has at least one fixture-based test" is qualitative, not numeric).

## Code of conduct

By contributing you agree to abide by the [Code of Conduct](CODE_OF_CONDUCT.md) (Contributor Covenant 2.1).

## License

By contributing you agree that your contributions will be licensed under the [MIT License](LICENSE).
