// @designspec/figma/artifact-schemas — Phase 8.1 sub-export.
//
// Scaffolding stub (Plan 08.1-01). Real schemas (fileArtifactSchema,
// variablesArtifactSchema, sourceMetaSchema) are authored in Plan 08.1-02
// using `zod/mini` per D-07/D-08. This empty re-export exists so:
//   1. `packages/figma/tsup.config.ts` (multi-entry) can resolve the entry,
//   2. `pnpm typecheck` passes repo-wide while the scaffolding wave runs in
//      parallel with subsequent waves,
//   3. consumers of the path-only sub-export (`@designspec/figma-plugin` at
//      build time, per D-01) do not see a broken module-resolution.
//
// The file is intentionally empty (`export {}`) — replaced wholesale in
// Plan 08.1-02.
export {}
