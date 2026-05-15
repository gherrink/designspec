/**
 * `runValidate` integration tests + commander wiring test (Plan 07-05 Task 2,
 * Tests 27-35).
 *
 * Strategy:
 *   - tmpDir created via `mkdtempSync` (matches Plan 04 Task 3 pattern; no
 *     forward dependency on Plan 07's `tmpProject` helper).
 *   - `__testConfig` seam bypasses `loadConfig` for unit-style integration
 *     tests; production paths through `loadConfig` are exercised by Plan 07
 *     e2e.
 *   - `createFakeFigmaSource` (Plan 04) provides the IR fixture; the
 *     `onPull` hook lets tests inject `ctx.log.error(...)` to exercise the
 *     LoggerWithCapture path.
 *   - stdout capture via `process.stdout.write` spy (vitest's `vi.spyOn`).
 */
import type {
  Component,
  EmitContext,
  EmitResult,
  Emitter,
  Ir,
  ResolvedConfig,
  SourceAdapter,
  SourceContext,
} from '@designspec/core'
import type { Buffer } from 'node:buffer'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import process from 'node:process'
import { Command } from 'commander'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { happyPath3Components } from '../../tests/fixtures/figma-responses/happy-path-3-components.js'
import { createFakeFigmaSource } from '../../tests/helpers/fakeFigmaSource.js'
import { silentLogger as testCapturingLogger } from '../../tests/helpers/silentLogger.js'
import { registerValidateCommand, runValidate } from './validate.js'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface ValidateConfigOverrides {
  source?: SourceAdapter
  emitters?: Emitter[]
  pipeline?: ResolvedConfig['pipeline']
  outDir: string
}

function makeTestConfig(overrides: ValidateConfigOverrides): ResolvedConfig & { outDir: string } {
  return {
    source: overrides.source ?? createFakeFigmaSource('happy-path-3-components'),
    // validate runs no emitters — but ResolvedConfig requires the field.
    emitters: overrides.emitters ?? [],
    pipeline: overrides.pipeline ?? [],
    outDir: overrides.outDir,
  }
}

function withSlot(component: Component, slotName: string, preferredComponents: string[] = [], slotNodeId = '2:1'): Component {
  return {
    ...component,
    slots: [
      ...component.slots,
      { name: slotName, preferredComponents, hasDefaultContent: false, nodeId: slotNodeId },
    ],
  }
}

function captureStdout(): { restore: () => void, output: () => string } {
  const chunks: string[] = []
  const spy = vi.spyOn(process.stdout, 'write').mockImplementation((chunk: unknown) => {
    chunks.push(typeof chunk === 'string' ? chunk : (chunk as Buffer).toString('utf8'))
    return true
  })
  return {
    restore: () => spy.mockRestore(),
    output: () => chunks.join(''),
  }
}

// Source adapter that injects a fixture IR with a mis-named component
// (`'badName'`) — exercises the namingConvention check end-to-end.
function badNameSource(): SourceAdapter {
  return {
    name: 'figma',
    async pull(_ctx: SourceContext): Promise<Ir> {
      const ir = JSON.parse(JSON.stringify(happyPath3Components)) as Ir
      // Add a 4th component with a bad name.
      ir.components.push({
        id: 'C-BAD',
        name: 'badName',
        description: '',
        source: { figmaKey: 'F-HAPPY', figmaName: 'badName', nodeId: '1:99' },
        props: [],
        slots: [],
        tokensUsed: [],
        variants: null,
        notes: [],
        tree: { kind: 'element', id: '1:99', name: 'badName', children: [] },
      })
      return ir
    },
  }
}

// Source adapter with a Slot that has no preferredComponents (exercises
// the slotWithoutPreferredComponents check + figmaUrl decoration on a
// slot-scoped Issue).
function slotWithoutPreferredSource(): SourceAdapter {
  return {
    name: 'figma',
    async pull(_ctx: SourceContext): Promise<Ir> {
      const ir = JSON.parse(JSON.stringify(happyPath3Components)) as Ir
      // Add a slot to the first component.
      ir.components[0] = withSlot(ir.components[0]!, 'children', [], '2:1')
      return ir
    },
  }
}

// Adapter pretending to be non-Figma (name !== 'figma'). Used by Test 33.
function nonFigmaSlotSource(): SourceAdapter {
  return {
    name: 'mock-source',
    async pull(_ctx: SourceContext): Promise<Ir> {
      const ir = JSON.parse(JSON.stringify(happyPath3Components)) as Ir
      ir.components[0] = withSlot(ir.components[0]!, 'children', [], '2:1')
      return ir
    },
  }
}

// Recording emitter (used by Test 34 to prove no emitter is wired in
// runValidate even when configured — validate runs no emitters).
function recordingEmitter(name: string, sink: { called?: boolean }): Emitter {
  return {
    name,
    async emit(_ir: Ir, _ctx: EmitContext): Promise<EmitResult> {
      sink.called = true
      return { written: [], removed: [], issues: [] }
    },
  }
}

// ---------------------------------------------------------------------------
// runValidate — Tests 27-34
// ---------------------------------------------------------------------------

describe('runValidate (D7-16)', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-validate-'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('test 27 — happy-path-3-components (all PascalCase, no slots): exit 0; no issue lines in output', async () => {
    const stdout = captureStdout()
    const config = makeTestConfig({ outDir: tmpDir })
    try {
      const code = await runValidate({
        log: testCapturingLogger().logger,
        __testConfig: config,
        __testFileId: 'F-HAPPY',
      })
      expect(code).toBe(0)
      const out = stdout.output()
      // No issues for the happy path — formatIssuesText returns ''.
      expect(out).toBe('')
    }
    finally {
      stdout.restore()
    }
  })

  it('test 28 — fixture with mis-named component: exit 0 (warns are non-blocking); output includes the issue under \'== validate ==\'', async () => {
    const stdout = captureStdout()
    const config = makeTestConfig({
      outDir: tmpDir,
      source: badNameSource(),
    })
    try {
      const code = await runValidate({
        log: testCapturingLogger().logger,
        __testConfig: config,
        __testFileId: 'F-HAPPY',
      })
      // Warns are non-blocking per D7-16 step 10.
      expect(code).toBe(0)
      const out = stdout.output()
      expect(out).toContain('== validate ==')
      expect(out).toContain('badName')
      expect(out).toMatch(/WARN/i)
    }
    finally {
      stdout.restore()
    }
  })

  it('test 29 — error-severity injected via source.ctx.log.error: exit 3; issue surfaces under \'== source ==\'', async () => {
    const stdout = captureStdout()
    const errorSource: SourceAdapter = {
      name: 'figma',
      async pull(ctx: SourceContext): Promise<Ir> {
        ctx.log.error('serious problem', { componentName: 'Button' })
        return JSON.parse(JSON.stringify(happyPath3Components)) as Ir
      },
    }
    const config = makeTestConfig({
      outDir: tmpDir,
      source: errorSource,
    })
    try {
      const code = await runValidate({
        log: testCapturingLogger().logger,
        __testConfig: config,
        __testFileId: 'F-HAPPY',
      })
      // Source-side error-severity Issue → exit 3 (figma-api / source-side)
      // per Phase 7 WR-01 fix. Pre-fix this returned 6, but `pull` mapped the
      // SAME condition to 7 — divergent. The mapper now escalates by
      // `Issue.source` so source-side errors get exit 3 in BOTH commands.
      expect(code).toBe(3)
      const out = stdout.output()
      expect(out).toContain('== source ==')
      expect(out).toContain('serious problem')
    }
    finally {
      stdout.restore()
    }
  })

  it('test 30 — --json mode: outputs `{ issues: Issue[] }` JSON to stdout; inner logger silent', async () => {
    const stdout = captureStdout()
    const config = makeTestConfig({
      outDir: tmpDir,
      source: badNameSource(),
    })
    try {
      const code = await runValidate({
        json: true,
        __testConfig: config,
        __testFileId: 'F-HAPPY',
      })
      expect(code).toBe(0)
      const out = stdout.output()
      // Output must parse as JSON matching { issues: Issue[] }.
      const parsed = JSON.parse(out) as { issues: { severity: string, source: string, message: string }[] }
      expect(parsed).toHaveProperty('issues')
      expect(Array.isArray(parsed.issues)).toBe(true)
      // The badName issue is present.
      const badNameIssue = parsed.issues.find(i => i.message.includes('badName'))
      expect(badNameIssue).toBeDefined()
      expect(badNameIssue?.source).toBe('validate')
    }
    finally {
      stdout.restore()
    }
  })

  it('test 31 — 3-stream aggregation order is canonical: source → transform → validate', async () => {
    const stdout = captureStdout()
    // Source-adapter Issue (via ctx.log.warn) → source: 'source'.
    // Pipeline transform that reports → source: 'transform'.
    // Validate-side check → source: 'validate'.
    const sourceWithLog: SourceAdapter = {
      name: 'figma',
      async pull(ctx: SourceContext): Promise<Ir> {
        ctx.log.warn('source-side flag', { componentName: 'Button' })
        return badNameSource().pull(ctx)
      },
    }
    const config = makeTestConfig({
      outDir: tmpDir,
      source: sourceWithLog,
      pipeline: [
        (ir, ctx) => {
          ctx.report({ severity: 'warn', message: 'transform-side flag', location: { componentName: 'Card' } })
          return ir
        },
      ],
    })
    try {
      const code = await runValidate({
        json: true,
        __testConfig: config,
        __testFileId: 'F-HAPPY',
      })
      expect(code).toBe(0)
      const parsed = JSON.parse(stdout.output()) as { issues: { source: string, message: string }[] }
      const sources = parsed.issues.map(i => i.source)
      // First entry: source. Find the indexes by source value.
      const firstSource = sources.indexOf('source')
      const firstTransform = sources.indexOf('transform')
      const firstValidate = sources.indexOf('validate')
      expect(firstSource).toBe(0)
      expect(firstTransform).toBeGreaterThan(firstSource)
      expect(firstValidate).toBeGreaterThan(firstTransform)
      // Source-stamped Issue is the captured warn.
      expect(parsed.issues[firstSource]?.message).toBe('source-side flag')
      // Transform-stamped Issue.
      expect(parsed.issues[firstTransform]?.message).toBe('transform-side flag')
    }
    finally {
      stdout.restore()
    }
  })

  it('test 32 — slot-scoped Issue with figmaNodeId: location.figmaUrl set when source is figma + fileId known', async () => {
    const stdout = captureStdout()
    const config = makeTestConfig({
      outDir: tmpDir,
      source: slotWithoutPreferredSource(),
    })
    try {
      const code = await runValidate({
        json: true,
        __testConfig: config,
        __testFileId: 'F-HAPPY',
      })
      expect(code).toBe(0)
      const parsed = JSON.parse(stdout.output()) as { issues: { location?: { figmaUrl?: string, figmaNodeId?: string } }[] }
      const slotIssue = parsed.issues.find(i => i.location?.figmaNodeId === '2:1')
      expect(slotIssue).toBeDefined()
      expect(slotIssue?.location?.figmaUrl).toBe('https://www.figma.com/file/F-HAPPY/?node-id=2%3A1')
    }
    finally {
      stdout.restore()
    }
  })

  it('test 33 — non-figma source: NO figmaUrl added even when figmaNodeId is set', async () => {
    const stdout = captureStdout()
    const config = makeTestConfig({
      outDir: tmpDir,
      source: nonFigmaSlotSource(),
    })
    try {
      const code = await runValidate({
        json: true,
        __testConfig: config,
        __testFileId: 'F-HAPPY',
      })
      expect(code).toBe(0)
      const parsed = JSON.parse(stdout.output()) as { issues: { location?: { figmaUrl?: string, figmaNodeId?: string } }[] }
      const slotIssue = parsed.issues.find(i => i.location?.figmaNodeId === '2:1')
      expect(slotIssue).toBeDefined()
      // Non-Figma source — figmaUrl MUST NOT be set.
      expect(slotIssue?.location?.figmaUrl).toBeUndefined()
    }
    finally {
      stdout.restore()
    }
  })

  it('test 34 — runValidate writes ZERO files (no .designspec/last-pull.json after run)', async () => {
    const stdout = captureStdout()
    const sink: { called?: boolean } = {}
    const config = makeTestConfig({
      outDir: tmpDir,
      source: badNameSource(),
      // Wire an emitter to prove validate does NOT call it. (REQ-validate-hygiene
      // — validate must NEVER invoke emitters.)
      emitters: [recordingEmitter('mdx', sink)],
    })
    try {
      await runValidate({
        log: testCapturingLogger().logger,
        __testConfig: config,
        __testFileId: 'F-HAPPY',
      })
      // No emitter invocation.
      expect(sink.called).toBeFalsy()
      // No manifest file at the v0.7 path (`<outDir>/last-pull.json`).
      expect(fs.existsSync(path.join(tmpDir, 'last-pull.json'))).toBe(false)
      // No IR-persistence file either.
      expect(fs.existsSync(path.join(tmpDir, 'last-pull.ir.json'))).toBe(false)
    }
    finally {
      stdout.restore()
    }
  })
})

// ---------------------------------------------------------------------------
// registerValidateCommand — Test 35
// ---------------------------------------------------------------------------

describe('registerValidateCommand (D7-16 commander wiring)', () => {
  it('test 35 — adds a `validate` subcommand with a `--json` flag', () => {
    const program = new Command()
    program.exitOverride()
    registerValidateCommand(program)
    const validateCmd = program.commands.find(c => c.name() === 'validate')
    expect(validateCmd).toBeDefined()
    // commander v14: options() returns Option[] with `flags` strings.
    const flags = validateCmd!.options.map(o => o.flags)
    expect(flags.some(f => f.includes('--json'))).toBe(true)
  })
})
