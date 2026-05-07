---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
---

Phase 2 — Core IR & interfaces. `@designspec/core` now ships the complete public surface downstream packages compile against: the Token IR (`TokenCollection`, `TokenMode`, `TokenVariable`, `TokenValue`) and Component IR (`Component`, `Prop`, `Slot`, `TokenReference`, `VariantMatrix`) as TypeScript types AND Zod 4 schemas, with a `validateIr` runtime validator that throws `Error` with `z.prettifyError`-formatted path-and-message diagnostics; the four semver-committed contracts `SourceAdapter`, `Emitter`, `Logger`, and `Issue` (with `IssueLocation` and the `warn`/`error`/`info` helpers); the `consoleLogger` reference implementation; the `Config` and `ResolvedConfig` types together with `ConfigSchema`, `validateConfig`, and the `defineConfig` identity helper for type-inference at the call site; the `Transform` and `TransformContext` types (the runner ships in Phase 3); and the IR helpers `findComponent`, `findToken`, `mapComponents`, and `mapTokens` (immutable, structurally-shared). Compile-time drift detection asserts each Zod schema infers to its TypeScript counterpart exactly. Under fixed-versioning the four downstream packages bump from `0.0.0` to `0.1.0` alongside `@designspec/core`; their public APIs are unchanged in this phase.
