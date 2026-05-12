/**
 * @designspec/figma-plugin — Sandbox ↔ UI postMessage envelope types.
 *
 * Plan 08.1-06 Task 1. Both `code.ts` (sandbox entry) and `ui.tsx` (Preact UI)
 * import these types so the wire-protocol shapes match by construction. The
 * file is type-only — no runtime code emitted.
 *
 * Five message variants (per Plan 06 `<interfaces>` spec):
 *
 *   • EXPORT_CLICKED      UI  → sandbox — user pressed an Export button.
 *   • EXPORT_READY        sandbox → UI  — validated artifacts ready to download.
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
  }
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
    | SettingsPersistMessage
    | SettingsLoadMessage
    | SettingsLoadedMessage
