import type { FigmaComponentNode, FigmaNodeBase, GetFileResponse } from '../client/types.ts'

/**
 * RED stub — typed exports so the test suite compiles, but returns empty
 * placeholder values that make Tests 1, 2, 5 fail at runtime. Plan 04-05
 * Task 2 (GREEN) replaces these bodies with the real walker + lookup.
 */

export interface ExtractedComponent {
  node: FigmaComponentNode
  parentSetKey?: string
}

export function extractComponentNodes(_document: FigmaNodeBase): ExtractedComponent[] {
  return []
}

export function buildComponentKeyToName(_response: GetFileResponse): Map<string, string> {
  return new Map<string, string>()
}
