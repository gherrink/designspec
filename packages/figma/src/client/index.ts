import type { Logger } from '@designspec/core'
import type {
  GetFileMetaResponse,
  GetFileResponse,
  GetLocalVariablesResponse,
} from './types.ts'

/**
 * Figma REST API client (D4-03) — RED-state stub.
 *
 * Plan 04-03 Task 1 (RED) commits this stub to lock the public signature so
 * the test file typechecks; Plan 04-03 Task 2 (GREEN) replaces the bodies
 * with the real `X-Figma-Token` + `retry()`-routed implementation. Same
 * pattern as Plan 04-02 (`retry.ts` RED stub).
 */
export interface FigmaClientOpts {
  token: string
  baseUrl?: string
  logger: Logger
}

export class FigmaClient {
  // Stub fields kept private to silence "declared-but-never-used" if the
  // RED-phase tests ever introspect them; replaced wholesale in GREEN.

  private readonly _opts: FigmaClientOpts

  constructor(opts: FigmaClientOpts) {
    this._opts = opts
  }

  async getFile(_fileId: string): Promise<GetFileResponse> {
    throw new Error('FigmaClient.getFile: not implemented yet (Plan 04-03 GREEN)')
  }

  async getFileMeta(_fileId: string): Promise<GetFileMetaResponse> {
    throw new Error('FigmaClient.getFileMeta: not implemented yet (Plan 04-03 GREEN)')
  }

  async getLocalVariables(_fileId: string): Promise<GetLocalVariablesResponse> {
    throw new Error('FigmaClient.getLocalVariables: not implemented yet (Plan 04-03 GREEN)')
  }
}
