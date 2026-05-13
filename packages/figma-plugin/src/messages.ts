/**
 * @designspec/figma-plugin — Sandbox ↔ UI postMessage envelope types.
 *
 * Plan 08.1-06 Task 1. Both `code.ts` (sandbox entry) and `ui.tsx` (Preact UI)
 * import these types so the wire-protocol shapes match by construction. The
 * file is type-only — no runtime code emitted.
 *
 * Six message variants (per Plan 06 `<interfaces>` spec + Phase 8.1 CR-03):
 *
 *   • EXPORT_CLICKED      UI  → sandbox — user pressed an Export button.
 *   • EXPORT_READY        sandbox → UI  — validated artifacts ready to download.
 *   • EXPORT_ERROR        sandbox → UI  — extraction / validation threw; the
 *                          UI clears its `busy` state so the user can retry
 *                          (Phase 8.1 CR-03; without this the buttons remain
 *                          disabled forever after any extraction error).
 *   • SETTINGS_PERSIST    UI  → sandbox — persist the remember-selection toggle.
 *   • SETTINGS_LOAD       UI  → sandbox — ask sandbox to read clientStorage.
 *   • SETTINGS_LOADED     sandbox → UI  — settings payload from clientStorage.
 *
 * `mode` on EXPORT_CLICKED is the three-way export selector matching the three
 * buttons in `ui.tsx` (Export everything / file only / variables only). The
 * sandbox composes the artifact payload accordingly.
 *
 * `payload` on EXPORT_READY carries the Zod-validated artifact bodies. The
 * fields are optional so the sandbox can omit `file` when the user picked
 * "variables only" and vice versa. `sourceMeta` is always present because the
 * disk-mediated source contract (D-21) requires provenance for every export.
 */

export interface ExportClickedMessage {
  type: 'EXPORT_CLICKED'
  mode: 'all' | 'file' | 'variables'
}

export interface ExportReadyMessage {
  type: 'EXPORT_READY'
  payload: {
    file?: unknown
    variables?: unknown
    sourceMeta: unknown
    /**
     * Sanitized Figma file name (`figma.root.name` with filesystem-unsafe
     * characters stripped). The UI uses it to name the generated zip
     * (`<fileName>-designspec.zip`) so a designer can hand the zip to a
     * developer with a meaningful name.
     */
    fileName: string
  }
}

/**
 * Sandbox → UI signal that the export pipeline threw (e.g. an
 * unsaved-file fileKey is null per CR-01, or a Zod validation failure on
 * the extracted shape). The UI uses this to clear its `busy` state so
 * the three Export buttons re-enable; `figma.notify` already surfaces
 * the operator-facing toast, so `reason` is supplied for future inline
 * display but the UI is not required to render it today (Phase 8.1
 * CR-03).
 */
export interface ExportErrorMessage {
  type: 'EXPORT_ERROR'
  reason: string
}

export interface SettingsPersistMessage {
  type: 'SETTINGS_PERSIST'
  rememberSelection: boolean
  exportFile: boolean
  exportVariables: boolean
}

export interface SettingsLoadMessage {
  type: 'SETTINGS_LOAD'
}

export interface SettingsLoadedMessage {
  type: 'SETTINGS_LOADED'
  rememberSelection: boolean
  exportFile: boolean
  exportVariables: boolean
}

export type PluginMessage
  = | ExportClickedMessage
    | ExportReadyMessage
    | ExportErrorMessage
    | SettingsPersistMessage
    | SettingsLoadMessage
    | SettingsLoadedMessage
