import type { Ir } from '../ir/types.ts'
import type { Issue } from './issue.ts'
import type { Logger } from './logger.ts'

/**
 * Context passed to every `Emitter.emit()` call.
 *
 * Per ADR-0007: this interface is committed under semver from v1 — only
 * additive changes are non-breaking.
 */
export interface EmitContext {
  log: Logger
  /** Resolved by the CLI from the user config — always an absolute path. */
  outDir: string
  /** When `true`, emitters MUST NOT write to disk. They MAY still return planned paths. */
  dryRun: boolean
}

/**
 * Result returned by `Emitter.emit()`.
 *
 * `issues[]` aggregates Issue records raised during emission; the CLI merges them
 * into the change manifest's `issues` array (REQ-change-manifest).
 */
export interface EmitResult {
  /** File paths written by this emit. */
  written: string[]
  /** File paths cleaned up (e.g. removed components). */
  removed: string[]
  /** Issues raised during emission. */
  issues: Issue[]
}

/**
 * An emitter writes IR-derived artifacts (MDX files, Style Dictionary source, etc.).
 *
 * Per ADR-0007 / CON-source-emitter-interfaces: this interface is committed under
 * semver from v1.
 */
export interface Emitter {
  name: string
  emit: (ir: Ir, ctx: EmitContext) => Promise<EmitResult>
}
