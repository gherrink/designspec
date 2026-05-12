// @designspec/figma/artifact-schemas — Phase 8.1 sub-export.
//
// RED-gate placeholder for Plan 08.1-02 Task 1. Types are declared so the
// failing test file (`tests/artifactSchemas.test.ts`) passes typecheck; the
// runtime values are deliberately broken so the 14 RED-gate tests fail.
// Task 2 (GREEN) replaces this file wholesale with the real `zod/mini`
// schemas per D-07 / D-08.
//
// Why types-without-runtime: this repo runs `pnpm -r typecheck` as a
// pre-commit hook (lefthook); a true RED commit (missing exports) would be
// blocked there. Cast the stub through `unknown` to satisfy the inferred
// `ZodMiniObject` type without importing the real zod runtime.

import type * as z from 'zod/mini'

type LooseObj = z.ZodMiniObject<Record<string, z.ZodMiniType>, z.core.$loose>

const RED_STUB = undefined as unknown as LooseObj

export const fileArtifactSchema: LooseObj = RED_STUB
export const variablesArtifactSchema: LooseObj = RED_STUB
export const sourceMetaSchema: LooseObj = RED_STUB
