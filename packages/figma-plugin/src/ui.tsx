/**
 * @designspec/figma-plugin — Preact UI iframe entry.
 *
 * Plan 08.1-06 Task 1. Renders the 3-button export form + remember-selection
 * toggle inside the Figma plugin iframe. All `figma.*` calls live in the
 * sandbox (`code.ts`) — this iframe communicates via `postMessage`.
 *
 * Three buttons (matches D-31 selection state):
 *   • Export everything   — file + variables + source.meta
 *   • Export file only    — file + source.meta
 *   • Export variables    — variables + source.meta
 *
 * Trust boundary (threat T-08.1-postmessage-spoof, T-3):
 *   Every `message` event MUST be filtered by the `evt.data?.pluginMessage`
 *   envelope check before dispatch. Figma injects internal messages onto the
 *   same `window` and the UI must ignore them.
 *
 * Download flow (RESEARCH.md §5.5): Blob → URL.createObjectURL → synthetic
 * `<a download>` click → revokeObjectURL. JSON is stringified with 2-space
 * indent + trailing newline so plugin-emitted bytes byte-match the REST
 * writer's atomic-write output (Plan 04). The byte-identity is required by
 * ROADMAP success criterion #2 ("REST + plugin produce identical bytes").
 */

import type { PluginMessage } from './messages.js'
import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'

function App(): preact.JSX.Element {
  // WR-01: exportFile/exportVariables are setters-only at this revision —
  // there are no UI controls bound to them and clickExport derives the
  // next values from the just-pressed button's mode. We keep the state
  // setters so SETTINGS_LOADED can hydrate persisted values (round-trip
  // observable on next open) and clickExport can write them through
  // before SETTINGS_PERSIST. The `_` prefix marks them allowed-unused
  // under the antfu ESLint preset's `unused-imports/no-unused-vars` rule.
  const [_exportFile, setExportFile] = useState(true)
  const [_exportVariables, setExportVariables] = useState(true)
  const [rememberSelection, setRememberSelection] = useState(false)
  const [busy, setBusy] = useState(false)

  // On mount: ask the sandbox to read clientStorage and populate state.
  useEffect(() => {
    sendToSandbox({ type: 'SETTINGS_LOAD' })
    const onMessage = (evt: MessageEvent): void => {
      // T-3 envelope check — Figma posts internal messages alongside ours.
      if (!evt.data?.pluginMessage)
        return
      const msg = evt.data.pluginMessage as PluginMessage
      if (msg.type === 'SETTINGS_LOADED') {
        setExportFile(msg.exportFile)
        setExportVariables(msg.exportVariables)
        setRememberSelection(msg.rememberSelection)
      }
      else if (msg.type === 'EXPORT_READY') {
        // WR-06: Stage the downloads with a small interval so the
        // browser does not throttle / suppress subsequent
        // URL.createObjectURL → a.click() chains. Chrome, Firefox, and
        // Safari prompt "Allow this site to download multiple files?"
        // on the first chained click and silently throttle later ones,
        // which previously left users with only file.json (the first
        // download) and no variables.json or source.meta.json — with
        // no UI signal that artifacts were missing. The 150 ms gap is
        // below user-perception threshold but past every major
        // browser's chained-click guard. setBusy(false) only fires
        // after the last download is queued.
        void (async () => {
          if (msg.payload.file) {
            downloadJson('file.json', msg.payload.file)
            await sleep(150)
          }
          if (msg.payload.variables) {
            downloadJson('variables.json', msg.payload.variables)
            await sleep(150)
          }
          if (msg.payload.sourceMeta)
            downloadJson('source.meta.json', msg.payload.sourceMeta)
          setBusy(false)
        })()
      }
      else if (msg.type === 'EXPORT_ERROR') {
        // CR-03: clear busy on sandbox-side failure so the three Export
        // buttons re-enable. figma.notify already shows the operator
        // toast (sandbox side); `msg.reason` is carried for a future
        // inline error surface but we don't render it today.
        setBusy(false)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  function clickExport(mode: 'all' | 'file' | 'variables'): void {
    setBusy(true)
    // WR-01: persist what the user JUST exported, not the unchanged
    // initial state. Pre-fix, exportFile/exportVariables were never
    // mutated by the UI (no checkbox controls exist), so the persisted
    // payload always reflected the defaults and SETTINGS_LOADED hydrated
    // the same defaults on next open — the toggle stored values the
    // user could neither read nor modify. Deriving from `mode` makes
    // "Remember selection" actually remember the user's three-button
    // choice.
    const nextFile = mode === 'all' || mode === 'file'
    const nextVars = mode === 'all' || mode === 'variables'
    setExportFile(nextFile)
    setExportVariables(nextVars)
    if (rememberSelection)
      sendToSandbox({ type: 'SETTINGS_PERSIST', exportFile: nextFile, exportVariables: nextVars, rememberSelection })
    sendToSandbox({ type: 'EXPORT_CLICKED', mode })
  }

  return (
    <div>
      <p>Export Figma source artifacts to disk.</p>
      <button type="button" disabled={busy} onClick={() => clickExport('all')}>Export everything</button>
      {' '}
      <button type="button" disabled={busy} onClick={() => clickExport('file')}>File only</button>
      {' '}
      <button type="button" disabled={busy} onClick={() => clickExport('variables')}>Variables only</button>
      <p>
        <label>
          <input type="checkbox" checked={rememberSelection} onChange={evt => setRememberSelection((evt.currentTarget as HTMLInputElement).checked)} />
          {' '}
          Remember selection
        </label>
      </p>
    </div>
  )
}

function sendToSandbox(message: PluginMessage): void {
  parent.postMessage({ pluginMessage: message }, '*')
}

/**
 * Small delay used by the download stager (WR-06). Returns a Promise
 * that resolves after `ms` milliseconds. Browser-only — the plugin's
 * UI iframe runs in a DOM-realm so setTimeout is available.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function downloadJson(filename: string, body: unknown): void {
  // Stringify with 2-space indent + trailing newline to byte-match the REST
  // writer's atomic-write output (Plan 04). Plugin + REST must produce
  // identical bytes per ROADMAP success criterion #2.
  const text = `${JSON.stringify(body, null, 2)}\n`
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

const root = document.getElementById('root')
if (root)
  render(<App />, root)
