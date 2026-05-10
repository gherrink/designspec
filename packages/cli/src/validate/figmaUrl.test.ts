/**
 * `buildFigmaUrl` unit tests (Plan 07-05 Task 1, Tests 8-10).
 *
 * Locks the documented format from `docs/technical-spec.md:406` and verifies
 * `encodeURIComponent` is applied to BOTH segments (fileId + nodeId), not
 * just the colon in the nodeId.
 */
import { describe, expect, it } from 'vitest'
import { buildFigmaUrl } from './figmaUrl.js'

describe('buildFigmaUrl (D7-18)', () => {
  it('test 8 — encodes the colon in nodeId as %3A', () => {
    expect(buildFigmaUrl('F123', '1:1')).toBe(
      'https://www.figma.com/file/F123/?node-id=1%3A1',
    )
  })

  it('test 9 — encodes a slash in fileId as %2F', () => {
    expect(buildFigmaUrl('file-with/slash', '1:1')).toBe(
      'https://www.figma.com/file/file-with%2Fslash/?node-id=1%3A1',
    )
  })

  it('test 10 — encodes a space in nodeId as %20 (proves encodeURIComponent applies to nodeId beyond just the colon)', () => {
    expect(buildFigmaUrl('F123', 'node-with spaces')).toBe(
      'https://www.figma.com/file/F123/?node-id=node-with%20spaces',
    )
  })
})
