---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
---

**Breaking layout change — every emitter now writes under a unified `.designspec/` root.**

The default output tree after `designspec init && designspec pull` is now:

```
.designspec/
├── specs/                       # mdxEmitter (per-component .mdx)
├── tokens/
│   ├── source/**/*.json         # styleDictionaryEmitter source tree
│   └── dist/                    # Style Dictionary CSS output
│       ├── tokens.light.css
│       └── tokens.dark.css
├── last-pull.json               # change manifest
└── last-pull.ir.json            # IR snapshot for the next pull's diff
```

The init template's `outDir` default is now `'./.designspec'` (was `'./specs'`). `mdxEmitter` writes into `<outDir>/specs/`. `styleDictionaryEmitter` defaults `sourceDir` to `<outDir>/tokens/source/` (was `ctx.outDir`). The bundled `style-dictionary.config.cjs` template's `source` globs and `buildPath` carry the `.designspec/` prefix (`.designspec/tokens/source/**/<Mode>.json` and `.designspec/tokens/dist/`). The manifest writer is now anchored to `outDir` — `<outDir>/last-pull.json` + `<outDir>/last-pull.ir.json` — rather than the hardcoded `<configDir>/.designspec/` it used before.

**Why.** This structurally closes the silent-data-loss bug from `PROPOSAL-style-dictionary-outdir-clobber.md`. The SD emitter's destructive D6-20 full-rewrite step (`fs.rm(sourceDir, { recursive, force })`) previously defaulted `sourceDir` to `ctx.outDir`, wiping every sibling emitter's output without any error or warning — verified end-to-end in a 2026-05-11 smoketest where mdxEmitter wrote a 17,513-byte MDX file that survived for milliseconds before SD's `fs.rm` swept it. The new default puts SD inside its own dedicated subtree. A runtime collision guard now throws BEFORE `fs.rm` when any caller passes a `sourceDir` equal to `ctx.outDir` OR a strict parent of it — naming both paths verbatim in the error message so misconfiguration is diagnosable without grepping source. Together the two layers make the bug structurally impossible: even copy-pasting an old `sourceDir: ctx.outDir` from a stale README cannot reach the destructive `fs.rm`. No README path snippets needed updating — `README.md` only references package layout, not the user-facing output tree.

**Migration.** Breaking change with no deprecation cycle (pre-1.0 per ADR-0007's synchronized fixed-versioning convention — minor bumps absorb breaking changes until v1.0). Existing projects must move artifacts manually OR re-scaffold:

```sh
# Easiest — re-scaffold with the new defaults.
rm -rf ./specs ./tokens && designspec init --force

# OR migrate in place.
mkdir -p .designspec
mv ./specs   .designspec/specs
mv ./tokens  .designspec/tokens
# If you have a checked-in style-dictionary.config.cjs, rerun init --force
# to regenerate it with the new .designspec/-prefixed source globs + buildPath,
# OR hand-edit the existing file to prefix both with `.designspec/`.
```

Users with a custom `outDir` need to update their `style-dictionary.config.cjs` `source` globs and `buildPath` to match the new prefix; running `designspec init --force` regenerates the SD config from `defaultSdConfig`. `.designspec/last-pull.json` is unchanged in the default case (the writer now anchors to `config.outDir`, and the default is `./.designspec` — so the physical path is identical to before, and existing diff history survives the upgrade). Users with a custom `outDir` will get a fresh manifest at the new `<outDir>/last-pull.json` location; the first post-upgrade `pull` reports "everything added".
