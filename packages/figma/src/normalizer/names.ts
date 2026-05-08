/**
 * RED stub — typed exports so the test suite compiles, but identity-pass
 * implementations that make all 4 names tests fail at runtime. Plan 04-05
 * Task 2 (GREEN) replaces these bodies with the real string-strip helpers.
 */

export function sanitizeSlotName(rawName: string): string {
  return rawName // stub: no stripping yet
}

export function normalizeComponentName(figmaName: string): string {
  return figmaName // stub: no stripping yet
}
