/**
 * `buildFigmaUrl` unit tests (Plan 07-05 Task 1, Tests 8-10).
 *
 * Locks the documented format from `docs/technical-spec.md:406` and verifies
 * `encodeURIComponent` is applied to BOTH segments (fileId + nodeId), not
 * just the colon in the nodeId.
 *
 * `parseFigmaUrl` unit tests (quick-260513-l2q) added below. Same file
 * because the helper is a sibling of `buildFigmaUrl` — see file-level
 * docblock in `./figmaUrl.ts` for the colocation rationale.
 */
import { describe, expect, it } from 'vitest'

import { ConfigValidationError } from '../errors/index.js'
import { buildFigmaUrl, parseFigmaUrl } from './figmaUrl.js'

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

describe('parseFigmaUrl (quick-260513-l2q)', () => {
  it('parses /file/<id>/... and returns the bare id', () => {
    expect(parseFigmaUrl('https://www.figma.com/file/aBcD1234EfGh/My-File')).toBe(
      'aBcD1234EfGh',
    )
  })

  it('parses /design/<id>/... (with query string) and returns the bare id', () => {
    expect(
      parseFigmaUrl('https://www.figma.com/design/aBcD1234EfGh/My-File?node-id=1-2'),
    ).toBe('aBcD1234EfGh')
  })

  it('returns a bare id verbatim (no URL shape)', () => {
    expect(parseFigmaUrl('aBcD1234EfGh')).toBe('aBcD1234EfGh')
  })

  it('trims leading/trailing whitespace from the input', () => {
    expect(parseFigmaUrl('  aBcD1234EfGh  ')).toBe('aBcD1234EfGh')
  })

  it('rejects empty input (after trim) with ConfigValidationError', () => {
    expect(() => parseFigmaUrl('')).toThrow(ConfigValidationError)
    expect(() => parseFigmaUrl('')).toThrow(/required/)
    expect(() => parseFigmaUrl('   ')).toThrow(ConfigValidationError)
    expect(() => parseFigmaUrl('   ')).toThrow(/required/)
  })

  it('rejects a URL with no /file/ or /design/ segment', () => {
    // `/proto/<id>/...` is a valid Figma URL form but is NOT the file-or-design
    // canonical shape — the extractor MUST fail loudly so the user re-pastes
    // the proper URL (or supplies a bare id).
    expect(() => parseFigmaUrl('https://www.figma.com/proto/aBcD/My-File')).toThrow(
      ConfigValidationError,
    )
    expect(() => parseFigmaUrl('https://www.figma.com/proto/aBcD/My-File')).toThrow(
      /Could not extract a Figma file id from URL/,
    )
  })

  it('accepts a scheme-less figma.com URL by prepending https:// before new URL()', () => {
    expect(parseFigmaUrl('www.figma.com/file/aBcD1234EfGh/My-File')).toBe(
      'aBcD1234EfGh',
    )
  })
})
