/**
 * Plan 08.1-06 Task 3 — Security: dist/code.js has zero outbound network calls.
 *
 * Threat T-08.1-plugin-exfil: the manifest declares
 * `networkAccess.allowedDomains: ['none']` (D-29 + A7). This file is the
 * EXECUTABLE counterpart — a static grep over the built IIFE asserting no
 * `fetch(`, `XMLHttpRequest`, or `new WebSocket` call survived the bundler.
 *
 * Without this test, a future dependency that quietly adds a `fetch(...)`
 * call would compile-pass + manifest-declare-pass, yet exfiltrate at runtime.
 * The declarative manifest line and this executable assertion MUST agree.
 *
 * Bundle is read once at module load; the three regex assertions split the
 * failure surface so a stack trace tells you immediately which API leaked.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const HERE = dirname(fileURLToPath(import.meta.url))
const SANDBOX = readFileSync(join(HERE, '..', 'dist', 'code.js'), 'utf8')
const UI = readFileSync(join(HERE, '..', 'dist', 'ui.html'), 'utf8')

const FAIL_HINT = 'manifest declares networkAccess.allowedDomains=["none"] — bundle must agree'

describe.each([
  ['dist/code.js (sandbox)', SANDBOX],
  ['dist/ui.html (iframe)', UI],
])('plugin-no-network — %s has zero network APIs (T-08.1-plugin-exfil)', (_name, bundle) => {
  it('contains no `fetch(` call', () => {
    expect(bundle, FAIL_HINT).not.toMatch(/\bfetch\s*\(/)
  })

  it('contains no `XMLHttpRequest` reference', () => {
    expect(bundle, FAIL_HINT).not.toMatch(/\bXMLHttpRequest\b/)
  })

  it('contains no `new WebSocket` construction', () => {
    expect(bundle, FAIL_HINT).not.toMatch(/\bnew\s+WebSocket\b/)
  })
})
