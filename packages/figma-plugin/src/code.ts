/**
 * @designspec/figma-plugin — Sandbox entry (Figma plugin IIFE).
 *
 * Plan 08.1-06 Task 1. Thin glue: marshals `figma.*` globals into the pure
 * extract functions (Plan 05), validates the output through the Zod schemas
 * (Plan 02), posts the artifact bundle to the Preact UI for download.
 *
 * Runtime sequence (D-30 + D-39, RESEARCH.md §5.2):
 *
 *   1. `await figma.loadAllPagesAsync()` — MANDATORY under
 *      `documentAccess: 'dynamic-page'` (D-39(d)). Without it,
 *      `findAllWithCriteria` throws on any PageNode.
 *   2. Enumerate document-scoped style + variable collections in parallel.
 *   3. For each PageNode (`figma.root.children`), call its subtree-scoped
 *      `findAllWithCriteria` once per type (COMPONENT, COMPONENT_SET).
 *      NEVER call `findAllWithCriteria` on `figma.root` itself (D-39(a)).
 *   4. Compose the FileArtifact / VariablesArtifact / SourceMeta envelopes
 *      via the pure extract functions in `./extract/`.
 *   5. Zod-validate at the trust boundary, then postMessage to the UI.
 *
 * Settings persistence (D-31): three booleans (exportFile / exportVariables /
 * rememberSelection) stored under one `clientStorage` key. Far below the
 * 5 MB quota.
 */

import type { FindCriteriaFn } from './extract/index.js'
import type { PluginMessage } from './messages.js'
import { fileArtifactSchema, sourceMetaSchema, variablesArtifactSchema } from '@designspec/figma/artifact-schemas'
import { extractComponents, extractFile, extractVariables } from './extract/index.js'

// Substituted at build time by esbuild's `define` from `package.json:version`
// (see `scripts/build.mjs`). Always a string literal in the IIFE.
declare const __PLUGIN_VERSION__: string

const SETTINGS_KEY = 'designspec.export-selection'
const ARTIFACT_SCHEMA_VERSION = 1

interface StoredSettings {
  exportFile: boolean
  exportVariables: boolean
  rememberSelection: boolean
}

const DEFAULT_SETTINGS: StoredSettings = { exportFile: true, exportVariables: true, rememberSelection: false }

figma.showUI(__html__, { width: 320, height: 280 })

figma.ui.onmessage = (msg: PluginMessage) => {
  if (msg.type === 'EXPORT_CLICKED') {
    void exportAll(msg.mode).catch((err) => {
      // CR-03: surface the failure both as a toast AND a postMessage so
      // the UI can clear its `busy` state. Without the EXPORT_ERROR
      // postMessage, the three Export buttons stay disabled forever
      // after any extraction error (the UI's setBusy(false) is only
      // wired to EXPORT_READY).
      const reason = err instanceof Error ? err.message : 'unknown error'
      figma.notify(`Export failed — ${reason}`, { error: true })
      figma.ui.postMessage({ type: 'EXPORT_ERROR', reason } satisfies PluginMessage)
    })
  }
  else if (msg.type === 'SETTINGS_LOAD') {
    void loadSettings()
  }
  else if (msg.type === 'SETTINGS_PERSIST') {
    void figma.clientStorage.setAsync(SETTINGS_KEY, { exportFile: msg.exportFile, exportVariables: msg.exportVariables, rememberSelection: msg.rememberSelection })
  }
}

async function loadSettings(): Promise<void> {
  const stored = ((await figma.clientStorage.getAsync(SETTINGS_KEY)) as StoredSettings | undefined) ?? DEFAULT_SETTINGS
  figma.ui.postMessage({ type: 'SETTINGS_LOADED', exportFile: stored.exportFile, exportVariables: stored.exportVariables, rememberSelection: stored.rememberSelection })
}

async function exportAll(mode: 'all' | 'file' | 'variables'): Promise<void> {
  // 1. MANDATORY under documentAccess: 'dynamic-page' (D-39(d)).
  await figma.loadAllPagesAsync()

  const wantFile = mode === 'all' || mode === 'file'
  const wantVariables = mode === 'all' || mode === 'variables'

  // 2. Document-scoped collections — no page-walk needed.
  const [paintStyles, textStyles, effectStyles, gridStyles, rawCollections, rawVariables] = await Promise.all([
    figma.getLocalPaintStylesAsync(),
    figma.getLocalTextStylesAsync(),
    figma.getLocalEffectStylesAsync(),
    figma.getLocalGridStylesAsync(),
    figma.variables.getLocalVariableCollectionsAsync(),
    figma.variables.getLocalVariablesAsync(),
  ])

  // 3. Components/sets — subtree-scoped per PageNode (D-39(a)). NEVER call
  // findAllWithCriteria on figma.root directly.
  //
  // Under documentAccess: 'dynamic-page' the sync `figma.getNodeById()` is
  // forbidden. We already iterate `figma.root.children` (PageNodes) here,
  // so close over a `Map<id, PageNode>` and reuse the refs inside the
  // findOnPage closure — avoids an async getNodeByIdAsync round-trip and
  // keeps the FindCriteriaFn contract synchronous.
  const pageNodes = new Map<string, PageNode>(figma.root.children.map(p => [p.id, p]))
  const pages = figma.root.children.map(p => ({ id: p.id, name: p.name }))
  const findOnPage: FindCriteriaFn = (pageId, criteria) => {
    const page = pageNodes.get(pageId)
    if (!page || page.type !== 'PAGE')
      return []
    return page.findAllWithCriteria({ types: [...criteria.types] }).map(n => ({ id: n.id, name: n.name, type: n.type as 'COMPONENT' | 'COMPONENT_SET', key: 'key' in n ? n.key : '', description: 'description' in n ? n.description : '' }))
  }
  const { components, componentSets } = extractComponents({ pages, findOnPage })

  const payload: { file?: unknown, variables?: unknown, sourceMeta: unknown, fileName: string } = {
    sourceMeta: composeSourceMeta(wantFile, wantVariables),
    fileName: sanitizeFileName(figma.root.name),
  }

  if (wantFile) {
    const styles = aggregateStyles({ paintStyles, textStyles, effectStyles, gridStyles })
    const document = walkDocumentTree(figma.root)
    const file = extractFile({ name: figma.root.name, lastModified: new Date().toISOString(), version: __PLUGIN_VERSION__, document, components, componentSets, styles })
    payload.file = fileArtifactSchema.parse(file)
  }
  if (wantVariables) {
    const variables = extractVariables({ rawCollections: rawCollections.map(serializeCollection), rawVariables: rawVariables.map(serializeVariable) })
    payload.variables = variablesArtifactSchema.parse(variables)
  }

  payload.sourceMeta = sourceMetaSchema.parse(payload.sourceMeta)
  figma.ui.postMessage({ type: 'EXPORT_READY', payload } satisfies PluginMessage)
}

/**
 * Sanitize a Figma file name for use in the exported zip filename.
 * Strips characters that are illegal on common filesystems (Windows is the
 * strictest) and collapses runs of whitespace / underscores. Falls back to
 * "figma-export" when the result is empty (e.g. a file named only with
 * stripped characters).
 */
function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*]/g, '') // strip Windows-illegal chars
    .replace(/\s+/g, '-') // whitespace runs -> single dash
    .replace(/-+/g, '-') // collapse repeats
    .replace(/^-+|-+$/g, '') // trim leading/trailing dashes
  return cleaned.length > 0 ? cleaned : 'figma-export'
}

function composeSourceMeta(wantFile: boolean, wantVariables: boolean): unknown {
  // CR-01: Fail loudly when `figma.fileKey` is nullish (brand-new unsaved
  // file, or some plugin contexts). Previously emitted `fileId: ''` which
  // passed the looseObject schema but produced a downstream
  // ArtifactFileIdMismatchError with the cryptic message
  // `produced for file ''`. The thrown Error is caught by the
  // figma.ui.onmessage handler and surfaced via `figma.notify` +
  // EXPORT_ERROR so the busy state also clears (see CR-03).
  if (!figma.fileKey) {
    throw new Error(
      'figma.fileKey is unavailable. Save this Figma file (Ctrl/Cmd+S) so it has a stable file id, then re-run the export.',
    )
  }
  const fileId = figma.fileKey
  const stamp = { source: 'plugin' as const, fetchedAt: new Date().toISOString(), pluginVersion: __PLUGIN_VERSION__ }
  return { designspecArtifactSchemaVersion: ARTIFACT_SCHEMA_VERSION, fileId, artifacts: { ...(wantFile ? { file: stamp } : {}), ...(wantVariables ? { variables: stamp } : {}) } }
}

function aggregateStyles(input: { paintStyles: ReadonlyArray<PaintStyle>, textStyles: ReadonlyArray<TextStyle>, effectStyles: ReadonlyArray<EffectStyle>, gridStyles: ReadonlyArray<GridStyle> }): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const push = (s: { id: string, key: string, name: string, type: string, description: string }, styleType: string): void => {
    out[s.id] = { key: s.key, name: s.name, description: s.description, styleType, remote: false }
  }
  for (const s of input.paintStyles) push(s, 'FILL')
  for (const s of input.textStyles) push(s, 'TEXT')
  for (const s of input.effectStyles) push(s, 'EFFECT')
  for (const s of input.gridStyles) push(s, 'GRID')
  return out
}

function walkDocumentTree(root: DocumentNode): unknown {
  return { id: root.id, name: root.name, type: root.type, children: root.children.map(walkPage) }
}

function walkPage(page: PageNode): unknown {
  return { id: page.id, name: page.name, type: page.type, children: page.children.map(c => walkScene(c, 0)) }
}

// WR-09: hard depth limit on the SceneNode walk. Figma allows arbitrarily
// nested frames/groups; pathological documents (or accidentally-built
// recursive component instances) could exceed Node's default call-stack
// limit (~10k frames) and the plugin would crash silently inside the
// sandbox, with only the figma.notify toast surfacing. 256 is well past
// any reasonable hand-built document and well below the stack ceiling.
const MAX_SCENE_DEPTH = 256

function walkScene(node: SceneNode, depth: number): unknown {
  if (depth > MAX_SCENE_DEPTH) {
    throw new Error(
      `Document tree exceeds maximum depth ${MAX_SCENE_DEPTH} at node '${node.name}' (${node.id}). `
      + `This usually indicates an accidental recursive component instance or a pathological frame nesting; `
      + `flatten the deepest branches and re-run the export.`,
    )
  }
  const base: Record<string, unknown> = { id: node.id, name: node.name, type: node.type }
  if ('children' in node && Array.isArray(node.children))
    base.children = node.children.map(c => walkScene(c, depth + 1))
  if ('key' in node && typeof node.key === 'string')
    base.key = node.key
  return base
}

function serializeCollection(c: VariableCollection): { id: string, name: string, modes: Array<{ modeId: string, name: string }>, defaultModeId?: string, hiddenFromPublishing?: boolean, remote?: boolean } {
  return { id: c.id, name: c.name, modes: c.modes.map(m => ({ modeId: m.modeId, name: m.name })), defaultModeId: c.defaultModeId, hiddenFromPublishing: c.hiddenFromPublishing, remote: c.remote }
}

function serializeVariable(v: Variable): { id: string, name: string, resolvedType: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN', variableCollectionId: string, valuesByMode: Record<string, unknown>, remote?: boolean, description?: string, hiddenFromPublishing?: boolean, scopes?: ReadonlyArray<string> } {
  return { id: v.id, name: v.name, resolvedType: v.resolvedType, variableCollectionId: v.variableCollectionId, valuesByMode: { ...v.valuesByMode }, remote: v.remote, description: v.description, hiddenFromPublishing: v.hiddenFromPublishing, scopes: [...v.scopes] }
}
