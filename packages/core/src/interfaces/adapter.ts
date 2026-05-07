import type { Ir } from '../ir/types.ts'
import type { Logger } from './logger.ts'

/**
 * Context passed to every `SourceAdapter.pull()` call.
 *
 * Per ADR-0007: this interface is committed under semver from v1 — only
 * additive changes are non-breaking.
 */
export interface SourceContext {
  log: Logger
  /** Adapters MAY cache to disk. Optional. */
  cacheDir?: string
}

/**
 * A source adapter pulls a complete IR from an external design source (e.g. Figma).
 *
 * Per ADR-0007 / CON-source-emitter-interfaces: this interface is committed under
 * semver from v1.
 */
export interface SourceAdapter {
  /** Used for logging and config reflection. */
  name: string
  pull: (ctx: SourceContext) => Promise<Ir>
}
