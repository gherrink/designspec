// RED-gate placeholder for Plan 08.1-03 Task 1.
//
// Why types-without-runtime: this repo runs `pnpm -r typecheck` as a
// pre-commit hook (lefthook). A true RED commit (missing module) would be
// blocked there with TS2305 missing-export errors. We satisfy typecheck by
// declaring the six function/constant signatures here; the runtime values
// are deliberately broken (`undefined as unknown as Fn`) so the 18 RED-gate
// tests in tests/artifactIO.test.ts fail at runtime (TypeError: x is not a
// function). Task 2 (GREEN) replaces this file wholesale with the real
// atomic-IO implementation per RESEARCH.md §6.2 / §6.3 / §8.1 / §8.2 /
// §10.2 / §10.3.

import type * as z from 'zod/mini'

type ReadArtifactFromDisk = <T>(absPath: string, schema: z.ZodMiniType<T>) => Promise<T>
type WriteArtifactToDisk = (absPath: string, body: unknown) => Promise<void>
type UpdateSourceMeta = (
  artifactsDir: string,
  artifact: 'file' | 'variables',
  block: { source: 'rest' | 'plugin', fetchedAt: string, pluginVersion?: string },
  consumerFileId: string,
) => Promise<void>
type CheckArtifactSchemaVersion = (stored: number, supported?: number) => void
type CheckPluginVersion = (stored: string, supportedMajor: number) => void

const RED_STUB = undefined as unknown as never

export const DEFAULT_ARTIFACTS_DIR: string = 'designspec/figma'

export const readArtifactFromDisk: ReadArtifactFromDisk = RED_STUB
export const writeArtifactToDisk: WriteArtifactToDisk = RED_STUB
export const updateSourceMeta: UpdateSourceMeta = RED_STUB
export const checkArtifactSchemaVersion: CheckArtifactSchemaVersion = RED_STUB
export const checkPluginVersion: CheckPluginVersion = RED_STUB
