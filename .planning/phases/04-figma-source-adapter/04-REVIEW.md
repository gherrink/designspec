---
phase: 04-figma-source-adapter
reviewed: 2026-05-08T00:00:00Z
depth: standard
files_reviewed: 35
files_reviewed_list:
  - packages/figma/package.json
  - packages/figma/src/index.ts
  - packages/figma/src/source.ts
  - packages/figma/src/client/index.ts
  - packages/figma/src/client/retry.ts
  - packages/figma/src/client/errors.ts
  - packages/figma/src/client/types.ts
  - packages/figma/src/extractor/components.ts
  - packages/figma/src/normalizer/index.ts
  - packages/figma/src/normalizer/tokens.ts
  - packages/figma/src/normalizer/components.ts
  - packages/figma/src/normalizer/props.ts
  - packages/figma/src/normalizer/slots.ts
  - packages/figma/src/normalizer/tokenRefs.ts
  - packages/figma/src/normalizer/names.ts
  - packages/figma/src/transforms/inferTokens.ts
  - packages/figma/tests/client/client.test.ts
  - packages/figma/tests/client/retry.test.ts
  - packages/figma/tests/extractor/components.test.ts
  - packages/figma/tests/normalizer/components.test.ts
  - packages/figma/tests/normalizer/names.test.ts
  - packages/figma/tests/normalizer/props.test.ts
  - packages/figma/tests/normalizer/slots.test.ts
  - packages/figma/tests/normalizer/tokenRefs.test.ts
  - packages/figma/tests/normalizer/tokens.test.ts
  - packages/figma/tests/public-surface.test.ts
  - packages/figma/tests/smoke.test.ts
  - packages/figma/tests/source.test.ts
  - packages/figma/tests/live/figma-source.live.test.ts
  - packages/figma/tests/transforms/inferTokens.test.ts
  - packages/figma/tests/helpers/loadFixture.ts
  - packages/figma/tests/helpers/silentLogger.ts
  - packages/figma/vitest.live.config.ts
  - .changeset/phase-4-figma-source-adapter.md
findings:
  critical: 0
  warning: 7
  info: 6
  total: 13
status: fixed
fixed_at: 2026-05-08T00:00:00Z
fixed:
  - WR-01
  - WR-02
  - WR-03
  - WR-04
  - WR-05
  - WR-06
  - WR-07
deferred:
  - IN-01
  - IN-02
  - IN-03
  - IN-04
  - IN-05
  - IN-06
---

# Phase 4: Code Review Report

**Reviewed:** 2026-05-08
**Depth:** standard
**Files Reviewed:** 35
**Status:** issues_found

## Summary

Reviewed the `@designspec/figma` source adapter (Phase 4). The architecture is sound and the security boundary is well-respected: token redaction is enforced via dedicated tests (Test 6 in client.test.ts; Test 4 in source.test.ts; Test 9 in retry.test.ts) and `FigmaApiError` only carries server-returned values. No `console.*` usage detected (D4-30 satisfied), the imperative composition in `defaultNormalizer` correctly avoids the `runPipeline` issue-stamp (D4-08), typography boundVariables are nested under `style` (D4-18), and SLOT graceful degradation matches D4-15. `inferTokens` is a sync identity transform (ADR-0004 compliant).

That said, I found seven warning-level issues — most concerning are: (a) `fetch` calls have no timeout/abort signal (a hung Figma response will hang the whole `pull` indefinitely, not just slow it), (b) `fileId` is interpolated raw into URLs without `encodeURIComponent` (path-injection / SSRF-adjacent if a future caller passes user-controlled IDs), and (c) two real correctness bugs in slot deduplication (`content2` collision with deduped `content2`) and in `findSlotNode` after dedup (looking up a renamed slot by its post-dedup name will miss the original-named SlotNode child). Several other findings concern body-parse safety, `Retry-After` parsing edge cases, and IR-shaping consistency.

## Warnings

### WR-01: `fetch` calls in `FigmaClient.request` have no timeout / AbortSignal

**File:** `packages/figma/src/client/index.ts:60-100`
**Issue:** The client invokes `fetch(url, { method: 'GET', headers: ... })` with no `signal` and no timeout. If Figma's API hangs (TCP keepalive but no body, slowloris-style stall, or Node's keep-alive socket reuse going stale), the promise never resolves and the entire `pull()` blocks forever. Phase 4's threat model and the phase context explicitly call out "fetch error/abort handling" as something to look for. The retry helper only handles HTTP-status-based failures, not connection-level stalls. Production CLI runs (Phase 7) will surface this as a "command never returns" UX bug; CI runs are protected only by vitest's per-test timeout, not by anything in production code.
**Fix:**
```ts
private async request<T>(path: string): Promise<T> {
  const url = `${this.baseUrl}${path}`
  return retry<T>(async (attempt) => {
    this.logger.debug(`GET ${path}`, { attempt })
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30_000) // 30s per-attempt
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { 'X-Figma-Token': this.token, Accept: 'application/json' },
        signal: controller.signal,
      })
      // ... existing body-handling code ...
    }
    finally {
      clearTimeout(timer)
    }
  }, { logger: this.logger })
}
```
Also add a `RequestTimeoutError` (or wrap the `AbortError` as `FigmaApiError({ status: 0, retryable: true, figmaMessage: 'request timeout' })`) so the retry loop can act on it.

### WR-02: `fileId` interpolated raw into URL path — no `encodeURIComponent`

**File:** `packages/figma/src/client/index.ts:49,53,57`
**Issue:** `/v1/files/${fileId}` interpolates the user-supplied `fileId` without URL-encoding. A `fileId` of e.g. `abc/../variables` would shift the request path; a `fileId` containing `?` or `#` would attach query/fragment to the path; a `fileId` with whitespace or non-ASCII characters would be silently mangled by `fetch`. The `figmaSource()` factory is the public entrypoint and Phase 7's CLI will pass the user-provided `--file` value straight through, so this is a real injection surface for misconfiguration (and an SSRF-adjacent concern even with `baseUrl` locked to `api.figma.com`, because crafted IDs could bypass server-side rate-limiting or hit unintended endpoints).
**Fix:**
```ts
async getFile(fileId: string): Promise<GetFileResponse> {
  return this.request<GetFileResponse>(`/v1/files/${encodeURIComponent(fileId)}`)
}
async getFileMeta(fileId: string): Promise<GetFileMetaResponse> {
  return this.request<GetFileMetaResponse>(`/v1/files/${encodeURIComponent(fileId)}/meta`)
}
async getLocalVariables(fileId: string): Promise<GetLocalVariablesResponse> {
  return this.request<GetLocalVariablesResponse>(`/v1/files/${encodeURIComponent(fileId)}/variables/local`)
}
```
Optionally add an early guard in `figmaSource()` rejecting fileIds that fail a simple `/^[A-Za-z0-9_-]+$/` regex.

### WR-03: Slot dedup produces `content2` collision when a raw slot is already named `content2`

**File:** `packages/figma/src/normalizer/slots.ts:48-65`
**Issue:** The dedup logic appends a counter to the *base* sanitized name without re-checking the renamed result against `usedNames`. Concretely, given three slot definitions `content#0:1`, `content#0:2`, `content2`:

1. Iter 1: `slotName = 'content'`, push slot named `'content'`, `usedNames = {content: 1}`.
2. Iter 2: `slotName = 'content'`, dedup → `'content2'`, push slot named `'content2'`, `usedNames = {content: 2}`.
3. Iter 3: `slotName = 'content2'`, `previousCount = usedNames.get('content2') = undefined`, push another slot named `'content2'`, `usedNames = {content: 2, content2: 1}`.

The output `slots[]` now has TWO entries named `'content2'`, violating slot-name uniqueness within a Component (and breaking downstream emitters that key by slot name). Pitfall 6 was meant to prevent exactly this case.
**Fix:** Track all *final* names in the same Map and loop until a fresh suffix is found:
```ts
function nextDedupedName(base: string, used: Set<string>): string {
  if (!used.has(base)) return base
  for (let i = 2; ; i++) {
    const candidate = `${base}${i}`
    if (!used.has(candidate)) return candidate
  }
}
// usage:
const used = new Set<string>()
for (const [rawName, def] of slotEntries) {
  const base = sanitizeSlotName(rawName)
  const finalName = nextDedupedName(base, used)
  if (finalName !== base) {
    issues.push(warn(`slot '${base}' on '${node.name}' has duplicate name after suffix-strip; renamed to '${finalName}' (raw key='${rawName}')`, ...))
  }
  used.add(finalName)
  // ... rest of loop with slotName = finalName
}
```

### WR-04: `findSlotNode` looks up the *deduped* slot name, but the SlotNode child is named after the *original* slot

**File:** `packages/figma/src/normalizer/slots.ts:83`
**Issue:** After Pitfall-6 dedup renames a slot from `content` → `content2`, the code calls `findSlotNode(node.children, slotName)` where `slotName === 'content2'`. But Figma's SlotNode child in the document tree is still named `content` (Figma adds the `#0:N` disambiguator only to the *property key*, not to the visible SlotNode's name). The find always misses, leading to `hasDefaultContent: false`, missing `nodeId`, and a spurious `info` issue ("SlotNode child not found"). The first slot in a duplicate pair is matched correctly (its `slotName` is still `content`); subsequent duplicates always fail to resolve their SlotNode. There is no test exercising "duplicate slot WITH children" — the unit test (`tests/normalizer/slots.test.ts:82-102`) constructs a node with `children: []`, so this regression slipped through.
**Fix:** Pass the pre-dedup base name (the post-`sanitizeSlotName` value) to `findSlotNode`:
```ts
// In the loop, keep both names:
const baseName = sanitizeSlotName(rawName)
const finalName = nextDedupedName(baseName, used)
// ... dedup warning + used.add(finalName) ...
const slotNode = findSlotNode(node.children ?? [], baseName)  // NOT finalName
// ... then build slot with name: finalName, nodeId from slotNode.id, etc.
```
Add a test fixture with two duplicate slot definitions whose SlotNode children both exist in `children[]` to lock this behavior in.

### WR-05: `extractTokenRefs` walks into nested COMPONENT subtrees, double-counting bound tokens across both extracted components

**File:** `packages/figma/src/normalizer/tokenRefs.ts:128-134`
**Issue:** `walkNodeForRefs` recurses unconditionally into `node.children`. The extractor (`extractor/components.ts:43-44`) already comments that nested COMPONENT/COMPONENT_SET nodes inside a COMPONENT are extracted as separate `ExtractedComponent` entries. Both the outer and inner COMPONENT are then normalized via `normalizeComponent`, each calling `extractTokenRefs` over its full subtree. The inner component's bound colors/typography therefore appear in BOTH the outer's `tokensUsed` and the inner's — not deduped, with the outer's `property` paths inheriting the inner's index (`fills[2].color` etc.) but no indication that the binding really lives on a child component. This produces incorrect IR for any design system where one COMPONENT is composed of nested COMPONENTs. The behavior is silently wrong; nothing warns about it.
**Fix:** Stop recursion at COMPONENT and COMPONENT_SET boundaries (the extractor will normalize them separately):
```ts
if (Array.isArray(node.children)) {
  for (const child of node.children) {
    if (child.type === 'COMPONENT' || child.type === 'COMPONENT_SET') continue
    walkNodeForRefs(child, idLookup, refs, issues)
  }
}
```
Add a fixture with `Card` (outer COMPONENT) containing `Icon` (inner COMPONENT) where `Icon` has a bound fill, and assert the outer's `tokensUsed` does NOT include the inner's binding.

### WR-06: `request<T>()` `await response.json()` on 2xx can throw `SyntaxError` that bypasses `FigmaApiError` semantics

**File:** `packages/figma/src/client/index.ts:73`
**Issue:** When Figma returns a 2xx with malformed JSON (rare but possible — e.g. truncated response, gateway corruption), `await response.json() as T` rejects with `SyntaxError`. That rejection propagates up through `retry()` (which doesn't catch it) and out of `pull()` as a raw `SyntaxError`. Callers catching `FigmaApiError` won't catch this. Phase 7's CLI exit-code mapping (`docs/technical-spec.md:412-421` per `errors.ts:11-12` doc-comment) keys on `FigmaApiError`, so a malformed-200 surfaces as a generic crash with no structured error shape.
**Fix:** Wrap the parse:
```ts
if (response.status >= 200 && response.status < 300) {
  let result: T
  try {
    result = await response.json() as T
  }
  catch (e) {
    throw new FigmaApiError({
      status: response.status,
      retryable: false,
      figmaMessage: `2xx response body parse failed: ${e instanceof Error ? e.message : 'unknown'}`,
    })
  }
  return { status: response.status, result }
}
```

### WR-07: `Retry-After` parsing accepts trailing-garbage values via `parseInt` (e.g. `"120abc"` → 120)

**File:** `packages/figma/src/client/retry.ts:90`
**Issue:** `Number.parseInt(ra, 10)` accepts any string that *starts* with digits, ignoring trailing garbage. `"120abc"` parses to 120 and immediately throws "exceeds 60s ceiling". `"5x"` parses to 5 and triggers a 5s wait. While Figma's server is unlikely to emit malformed values, the spec also allows HTTP-date format (RFC 7231 §7.1.3), which `parseInt` silently rejects (NaN → falls through to backoff — fine). The code says "non-integer → ignored (fall through to backoff)" but `parseInt` does NOT enforce strict integer parsing.
**Fix:** Use `Number(ra)` with `Number.isInteger` guard, or a strict regex:
```ts
const ra = res.retryAfter
const trimmed = typeof ra === 'string' ? ra.trim() : ''
const parsed = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN
if (Number.isFinite(parsed) && parsed > 0) {
  // ... unchanged
}
```
Document HTTP-date support as out-of-scope explicitly (or add a `Date.parse(trimmed)`-based path for the date format).

## Info

### IN-01: `process.env.FIGMA_TOKEN` reads happen at `pull()` time, not at `figmaSource()` time

**File:** `packages/figma/src/source.ts:46`
**Issue:** The token is resolved inside `pull()` (line 46), so calling `figmaSource({ fileId })` at config-load time succeeds even when the env var is unset; the failure surfaces only when `pull()` runs. This is consistent with the docstring ("Throws a clear Error if neither is provided") but it means the failure mode is delayed past the point the user expects to learn about a misconfiguration. Not a defect — but consider a fail-fast variant or a `validateOpts()` helper for the CLI.
**Fix:** Add a doc note or expose `figmaSource.assertEnv(): void` that the CLI can call eagerly after parsing options.

### IN-02: Empty `IssueLocation` object passed to logger as truthy meta

**File:** `packages/figma/src/normalizer/index.ts:250-253`
**Issue:** `routeIssue` does `const meta = issue.location as Record<string, unknown> | undefined; if (meta) log.warn(message, meta)`. `IssueLocation` is "all-optional fields"; if a caller constructs `warn(msg, {})` (an empty object), `meta` is truthy (`{}` is truthy), so the logger receives an empty object — slightly noisier than the `meta-undefined` branch but harmless. Worth tightening to `if (meta && Object.keys(meta).length > 0)` or just always passing meta and letting the logger decide.
**Fix:**
```ts
const meta = issue.location && Object.keys(issue.location).length > 0
  ? issue.location as Record<string, unknown>
  : undefined
```

### IN-03: `tokens.ts` `values[modeId] = ...` could be polluted via `__proto__` key in untrusted Figma JSON

**File:** `packages/figma/src/normalizer/tokens.ts:151-164`
**Issue:** `values` is a freshly-created `Record<string, TokenValue>`. The loop iterates `Object.entries(variable.valuesByMode)`. If a malicious/odd Figma response contains `valuesByMode: { "__proto__": ... }` (own property), the assignment `values["__proto__"] = ...` invokes the prototype setter and mutates `values`'s prototype (not `Object.prototype` globally — `JSON.parse` creates own properties only — but downstream reads like `values[someUnrelatedKey]` could now traverse the polluted prototype). The risk is low because (a) Figma's API will not emit such keys, and (b) `Object.prototype` isn't globally affected. Still, defensive coding: use `Object.create(null)` for the value bag, or skip reserved keys.
**Fix:**
```ts
const values: Record<string, TokenValue> = Object.create(null)
for (const [modeId, raw] of Object.entries(variable.valuesByMode)) {
  if (modeId === '__proto__' || modeId === 'constructor') continue
  // ... unchanged
}
```
Apply the same treatment in `idLookup`/`variablesByCollection` only if you also switch them to plain objects — currently they're `Map`s, which are immune.

### IN-04: `client/index.ts` does not guard against `baseUrl` ending with a trailing slash

**File:** `packages/figma/src/client/index.ts:61`
**Issue:** `const url = `${this.baseUrl}${path}`` produces `https://api.figma.com//v1/files/...` if a caller passes `baseUrl: 'https://api.figma.com/'`. The default has no trailing slash, but the public `FigmaSourceOptions.baseUrl` is documented as a test-only override and a downstream test may pass either form.
**Fix:** Strip a trailing `/` in the constructor: `this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')`.

### IN-05: `extractTokenRefs` recurses through SLOT default-content children

**File:** `packages/figma/src/normalizer/tokenRefs.ts:128-134`
**Issue:** Default content inside a SlotNode (e.g. a `TEXT` node with bound typography variables) is walked and its bindings end up on the *outer* component's `tokensUsed`. Whether this is correct is debatable: arguably default-content tokens belong to the slot's *fallback* rendering and shouldn't be advertised on the outer component. The current behavior is undocumented either way. Pair with WR-05's recursion fix: a stricter walker could also skip `node.type === 'SLOT'` subtrees.
**Fix:** Decide: either document the inclusion explicitly in `tokenRefs.ts`'s top JSDoc, or skip SLOT subtrees the same way COMPONENT/COMPONENT_SET should be skipped (WR-05).

### IN-06: `defaultNormalizer.routeIssue` re-stamps issues already routed to log — no `report` channel

**File:** `packages/figma/src/normalizer/index.ts:249-267`
**Issue:** Adapter-side issues route through `ctx.log.warn/info/error`. There is no `ctx.report` channel for the source layer, so adapter-emitted issues never join the structured Issues stream that transforms feed into. The `Issue` shape has `source: 'source'` defined for exactly this case (`packages/core/src/interfaces/issue.ts:12`). If Phase 7's `validate` command consumes Issues from a unified collector, source-side warnings emitted here will be invisible to it. Confirm via the Phase 7 consumer that log-only routing is the intended contract.
**Fix:** Either (a) add a `ctx.report` field to `SourceContext` and route through it, or (b) document explicitly in `source.ts` that source-side issues are log-only and the change manifest's Issues array is transform-side only.

---

_Reviewed: 2026-05-08_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
