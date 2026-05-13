---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/figma-plugin": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
---

**Breaking layout change — Figma plugin artifacts now live under the unified `.designspec/` root.**

The default Figma plugin artifacts directory moved from `./designspec/figma/` to `./.designspec/figma/`. Concretely: `DEFAULT_ARTIFACTS_DIR` exported from `@designspec/figma` is now `'.designspec/figma'`; `designspec init` writes its sentinel at `.designspec/figma/.gitkeep` (with `--commit-artifacts yes`) or appends `.designspec/figma/` to `.gitignore` (with `--commit-artifacts no`); the stdout plugin-guidance block now displays `./.designspec/figma/` as the canonical drop point for `file.json`, `variables.json`, and `source.meta.json`.

**Why.** This closes the loop opened by `.changeset/quick-260511-lr3-designspec-root-layout.md`, which moved every emitter's OUTPUT under `outDir: './.designspec'`. The Figma plugin's INPUT artifacts were the only piece still rooted at a dotless sibling — every freshly-initialized project ended up with two top-level designspec-related directories (`./.designspec/` for outputs, `./designspec/` for inputs) and the AGENT.md template's claim that "all designspec output lives under the unified `./.designspec/` root" was not literally true. After this change INPUT and OUTPUT share one top-level root and the claim holds. The leading dot also matches the prevailing convention for tool-managed directories (`.git/`, `.changeset/`, `.vscode/`).

**Migration.** Breaking change with no deprecation cycle (pre-1.0 per ADR-0007's synchronized fixed-versioning convention — minor bumps absorb breaking changes until v1.0). No migration tooling is shipped — there are no released users yet. Existing in-development checkouts:

```sh
# Move the artifact directory into the unified root.
mv designspec/figma .designspec/figma
rmdir designspec 2>/dev/null   # remove the now-empty dotless parent

# Update .gitignore if you have commitArtifacts: no
sed -i 's|^designspec/figma/$|.designspec/figma/|' .gitignore
# (or: re-run `designspec init --force --commit-artifacts no` to re-append the canonical line)
```

Users with a custom `artifactsDir` override in `designspec.config.ts` (`figmaSource({ artifactsDir: '...' })`) are unaffected — the override is honoured verbatim by `resolveArtifactsDir`; only the default value moved.

ADR-0009's historical body (path examples at lines 64, 76, 88, 155, 190) is **not** rewritten — an "Update (2026-05-13)" note appended at the bottom records the move and supersedes the historical examples for current-default purposes.
