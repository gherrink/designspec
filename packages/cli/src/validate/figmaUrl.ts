/**
 * `buildFigmaUrl(fileId, nodeId)` — pure helper producing a Figma deep-link
 * targeting a specific node (Phase 7 D7-18).
 *
 * Format per `docs/technical-spec.md:406`:
 *
 *     https://www.figma.com/file/<encoded-fileId>/?node-id=<encoded-nodeId>
 *
 * `fileId` and `nodeId` are user-supplied (sourced from `Config` + `Ir`); both
 * pass through `encodeURIComponent` per the precedent at
 * `packages/figma/src/client/index.ts:65,69,73`. `nodeId` typically contains a
 * colon (`1:1`) which must be percent-encoded to survive copy/paste through
 * URL-aware shells and chat clients (`%3A`).
 *
 * CLI-local — NOT in `@designspec/figma` — so URL conventions can evolve
 * without a semver bump on the source-adapter package surface (D7-18
 * rationale).
 */
export function buildFigmaUrl(fileId: string, nodeId: string): string {
  return `https://www.figma.com/file/${encodeURIComponent(fileId)}/?node-id=${encodeURIComponent(nodeId)}`
}
