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
 * Download flow: one ZIP per export click. We previously fired N separate
 * downloads (file.json + variables.json + source.meta.json) with a 150 ms
 * stager (WR-06), but modern Chromium / CEF (Figma desktop's embedded
 * browser) silently drops all but the first download in an automated
 * chain regardless of timing. Bundling everything into a single
 * `<fileName>-designspec.zip` makes the export atomic and survives the
 * browser's multi-download guard. JSON files inside the zip are still
 * stringified with 2-space indent + trailing newline, so once the
 * designer unzips for the developer the bytes byte-match the REST
 * writer's atomic-write output (Plan 04) — required by ROADMAP success
 * criterion #2 ("REST + plugin produce identical bytes").
 */

import type { PluginMessage } from './messages.js'
import { zipSync } from 'fflate'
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
        // One zip per export so the browser never sees more than one
        // automated download — see file-level JSDoc for why WR-06's
        // chained stager was retired. The zip contains only the
        // artifacts the user asked for (file / variables / always
        // source.meta).
        const entries: Record<string, Uint8Array> = {}
        if (msg.payload.file)
          entries['file.json'] = jsonBytes(msg.payload.file)
        if (msg.payload.variables)
          entries['variables.json'] = jsonBytes(msg.payload.variables)
        if (msg.payload.sourceMeta)
          entries['source.meta.json'] = jsonBytes(msg.payload.sourceMeta)
        downloadZip(`${msg.payload.fileName}-designspec.zip`, entries)
        setBusy(false)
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
 * Encode a JSON-serializable value to a Uint8Array using the same byte
 * format the REST writer uses on disk (2-space indent + trailing newline).
 * The bytes inside the zip are therefore byte-identical to what `pull`
 * would write — a developer can unzip the export straight into the
 * project's artifacts dir.
 */
function jsonBytes(body: unknown): Uint8Array {
  const text = `${JSON.stringify(body, null, 2)}\n`
  return new TextEncoder().encode(text)
}

function downloadZip(filename: string, entries: Record<string, Uint8Array>): void {
  const zipped = zipSync(entries)
  // fflate returns a Uint8Array view; copy into the Blob to detach from
  // its (potentially shared) underlying buffer per the structured-clone
  // contract used by Blob/URL.createObjectURL.
  const blob = new Blob([zipped], { type: 'application/zip' })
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
