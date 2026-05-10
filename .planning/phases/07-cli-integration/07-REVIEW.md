---
phase: 7
slug: cli-integration
status: issues_found
depth: standard
files_reviewed: 24
critical: 1
warning: 7
info: 6
created: 2026-05-10
---

# Phase 7: Code Review Report

**Reviewed:** 2026-05-10
**Depth:** standard
**Files Reviewed:** 24
**Status:** issues_found

## Summary

The Phase 7 CLI integration is well-architected and largely correct: exit-code priorities and structural fallbacks are sound, partial-failure semantics are honored, REQ-validate-hygiene's "writes nothing to disk" is enforced, the manifest schema versioning is stamped from a typed const (cannot go missing), and `stripPulledAt` correctly removes the volatile timestamp before emit. The `LoggerWithCapture` whitelist guards against credential leakage in captured Issue meta (verified by tests).

However, one **BLOCKER** breaks REQ-validate-hygiene and REQ-change-manifest in production: both `validate` and the manifest writer cannot read `fileId` from the `figmaSource()` adapter, because Phase 4's adapter captures `opts.fileId` in a closure and never exposes it on the returned `SourceAdapter`. The CLI's "defensive read" (`config.source.opts?.fileId`) always misses in production runs, so manifests get `source.fileId: 'unknown'` and `validate` issues never receive their pre-built `figmaUrl` deep-links.

Several warnings flag inconsistent exit-code semantics (source-adapter `error`-level Issues map to exit 6 in `validate` and exit 7 in `pull` for the same condition), a version mismatch (`package.json` says `0.0.0`, `cli.ts` reports `0.6.0`), silent JSON-parse swallowing on the previously-persisted manifest/IR files (TOCTOU/corruption blind spot), and an over-strict token naming regex that warns on the very common `color.500`-style segments. Info items are mostly cosmetic.

## Critical Issues

### CR-01: `pull` and `validate` cannot read `fileId` from `figmaSource()` — manifest writes `source.fileId: 'unknown'`; `validate` never produces `figmaUrl` deep-links

**Files:**
- `packages/cli/src/commands/pull.ts:254-266` (`resolveFileId`)
- `packages/cli/src/commands/validate.ts:115-125` (`resolveFileId`)
- Confirmed at `packages/figma/src/source.ts:42-73` — `figmaSource(opts)` returns `{ name, pull }` with `opts.fileId` captured in a closure; **no `opts` field is exposed on the returned adapter**.

**Issue:** Both commands attempt a defensive read via `(config.source as { opts?: { fileId?: string } }).opts?.fileId`. The shipped `figmaSource()` factory does NOT expose `.opts` on the returned `SourceAdapter`, so this read always returns `undefined` outside of the `__testFileId` test seam.

Consequences in production:
1. **Manifest** (`pull`): `manifest.source.fileId` is hard-coded to `'unknown'` (`pull.ts:265`), violating REQ-change-manifest § "manifest schema matches `docs/technical-spec.md:511-545` verbatim" — the spec requires the real Figma file id.
2. **Validate**: `decorateWithFigmaUrl` early-returns when `fileId` is `undefined` (`validate.ts:94`), so **no Issue ever gets a `figmaUrl`** in production, violating REQ-validate-hygiene § "pre-build `figmaUrl` deep links". `e2e-validate` integration coverage relies on `__testFileId` and never exercises the real adapter path.
3. The unsafe cast `config.source as { opts?: { fileId?: string } }` is a structural duck-type fishing expedition that masks the design defect at the type level. TypeScript would have caught the missing field if the cast were not present.

**Fix:** Two clean options — pick one:

Option A (preferred — minimal surface change): expose `fileId` (read-only) on the returned `SourceAdapter` from `@designspec/figma`. The adapter already commits `name: 'figma'` as part of its public surface; adding a `fileId` field is additive.

```ts
// packages/figma/src/source.ts
export function figmaSource(opts: FigmaSourceOptions): SourceAdapter & { fileId: string } {
  return {
    name: 'figma',
    fileId: opts.fileId, // additive — same trust level as `name`; never includes the token
    async pull(ctx) { /* … */ },
  }
}
```

Then in the CLI:

```ts
function resolveFileId(config: ResolvedConfig, testFileId?: string): string | undefined {
  if (testFileId !== undefined) return testFileId
  if (config.source.name === 'figma' && typeof (config.source as { fileId?: unknown }).fileId === 'string') {
    return (config.source as { fileId: string }).fileId
  }
  return undefined
}
```

Option B (no figma-package change): plumb `fileId` through `Config` itself (e.g. `Config.figmaFileId?: string` resolved by `loadConfig`). More invasive but keeps `SourceAdapter` minimal.

After fixing, `pull.ts:265` should treat `'unknown'` as a debug-only fallback (or remove it entirely and surface a real error if no `fileId` can be resolved for a `'figma'` source). Add an integration test that runs `pull` (or `validate`) WITHOUT the `__testFileId` seam and asserts the manifest's `source.fileId` and `figmaUrl` carry the real id.

---

## Warnings

### WR-01: Source-adapter `error`-severity Issues map to exit 6 in `validate` but exit 7 in `pull` for the same condition

**Files:**
- `packages/cli/src/commands/validate.ts:203-204` — `return hasError ? 6 : 0`
- `packages/cli/src/errors/exitCode.ts:139-143` — `if (allIssues.some(i => i.severity === 'error')) candidates.push(7)`
- `packages/cli/src/commands/pull.ts:241` — `return mapErrorToExitCode(errors, allIssues)`

**Issue:** When a source adapter calls `ctx.log.error(...)`, the captured Issue is stamped `source: 'source'`, severity `'error'`. In `pull`, this flows through `mapErrorToExitCode` and triggers priority 7 (emitter). In `validate`, the same condition triggers exit 6 (IR/transform). Both categorizations are wrong — a source-side error is neither an emitter failure nor an IR/transform failure; per CON-error-handling that's exit 3 (figma-api) territory. Worse, the two CLI commands disagree on the categorization.

**Fix:** Either:
- Pass `validate`'s aggregated Issues through `mapErrorToExitCode` like `pull` does (consistency); the priority hierarchy then handles source/transform/emitter Issues uniformly. Document the `validate`-specific exit code in CON-error-handling.
- Or split the issue-escalation branch in `mapErrorToExitCode` by `Issue.source`: source/transform issues escalate to a "structural problem" code (3 or 6 — pick one); emitter issues stay at 7. Then have `validate` reuse the mapper directly.

Either choice removes the `pull`/`validate` divergence and ensures the same condition produces the same exit code regardless of command.

---

### WR-02: `package.json` version drifts from `cli.ts`'s hardcoded `'0.6.0'`

**Files:**
- `packages/cli/package.json:4` — `"version": "0.0.0"`
- `packages/cli/src/runCli.ts:40` — `.version('0.6.0')`

**Issue:** The bin will report `designspec --version` → `0.6.0` even though the published package version is `0.0.0`. CONTEXT.md D7-31 mandates a bundled minor changeset bumping all five packages to `0.6.0`; either the version was hand-coded ahead of changeset execution or the changeset never ran. CI consumers that branch on `--version` output get a value that doesn't match the installed package.

**Fix:** Read the version dynamically from `package.json` at build time, OR have changesets/release tooling drive both fields. A common pattern with tsup:

```ts
// scripts/inject-version.ts (tsup pre-build) — reads package.json.version → defines __VERSION__
// runCli.ts: .version(__VERSION__)
```

Or simpler: import `version` from `../package.json` (set `resolveJsonModule: true`) and pass it to `.version(version)`. Either way, the two MUST not be hand-maintained in lock-step.

---

### WR-03: `readPreviousManifest` / `readPreviousIr` silently swallow ALL errors — corruption is indistinguishable from "first run"

**File:** `packages/cli/src/manifest/buildManifest.ts:114-123, 162-171`

**Issue:** Both readers do `try { JSON.parse(fs.readFileSync(...)) } catch { return undefined }`. The catch-all ignores:
- ENOENT (legitimate — first run) — correctly handled.
- Permission errors (EACCES) — silently masked; user sees "everything added" with no log.
- Corrupt JSON (e.g., user manually edited `last-pull.json`, partial write from a crash) — silently masked; the next `pull` reports every component as `added`, which then OVERWRITES the corrupt file with a "first run" state, losing the previous diff history.
- Schema-version mismatch (future v2) — masked; v2 reader on a v1 file silently treats as first run.

This is a TOCTOU/corruption blind spot. The manifest is a stated public contract (CON-change-manifest-schema, semver-from-v1).

**Fix:** Distinguish ENOENT from other errors:

```ts
export async function readPreviousManifest(configDir: string): Promise<ChangeManifest | undefined> {
  const filePath = path.join(configDir, '.designspec', 'last-pull.json')
  let content: string
  try {
    content = await fs.readFile(filePath, 'utf8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw new Error(`Failed to read previous manifest at ${filePath}: ${(err as Error).message}`)
  }
  try {
    const parsed = JSON.parse(content) as ChangeManifest
    if (parsed.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
      throw new Error(`Unsupported manifest schemaVersion ${parsed.schemaVersion} at ${filePath}; expected ${MANIFEST_SCHEMA_VERSION}`)
    }
    return parsed
  } catch (err) {
    throw new Error(`Failed to parse previous manifest at ${filePath}: ${(err as Error).message}`)
  }
}
```

Same treatment for `readPreviousIr` (no schemaVersion there, but ENOENT vs parse-error vs IO-error must still be distinguished).

---

### WR-04: `namingConvention` regex rejects every token whose name contains a numeric segment (`color.500`, `space.16`, etc.)

**File:** `packages/cli/src/validate/checks/namingConvention.ts:20`

**Issue:** `DOT_PATH = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/` requires every dot-separated segment to begin with a letter. Real-world design-token systems routinely use numeric scale segments — Material Design's `color.primary.500`, Tailwind's `space.16`, Radix's `gray.50`. The default check would warn against every such token, generating noise and pushing users to disable the check. The plan defers per-project regex configuration to v2, so v1 ships with this default broadly applied.

**Fix:** Loosen the segment pattern to accept numeric segments after the first:

```ts
// First segment must start with a letter (dot-path prefix).
// Subsequent segments may start with a digit (e.g. `color.500`).
const DOT_PATH = /^[a-z][a-z0-9]*(?:\.[a-z0-9][a-z0-9]*)*$/
```

Or skip numeric-only segments entirely. Add tests for `'color.primary.500'` and `'space.16'` passing the default check.

---

### WR-05: `runChecks` has no per-check error isolation — one buggy check crashes the entire `validate` command

**File:** `packages/cli/src/validate/checks/index.ts:17-22`

**Issue:** The composer is a flat spread: `[...namingConvention(ir), ...slotWithoutPreferredComponents(ir)]`. If a future check throws (e.g., a TypeError on a malformed IR field with a missing optional), the entire `validate` command crashes. The user sees a stack trace rather than the partial issue list. This breaks the principle that `validate` is a reporting tool — it should surface what it can find, not abort on the first hiccup.

**Fix:** Wrap each check in a try/catch and emit a `source: 'validate'` `error`-severity Issue when a check throws:

```ts
function safeCheck(name: string, fn: (ir: Ir) => Issue[], ir: Ir): Issue[] {
  try {
    return fn(ir)
  } catch (err) {
    return [{
      severity: 'error',
      source: 'validate',
      message: `validate check '${name}' threw: ${(err as Error).message}`,
    }]
  }
}

export function runChecks(ir: Ir): Issue[] {
  return [
    ...safeCheck('namingConvention', namingConvention, ir),
    ...safeCheck('slotWithoutPreferredComponents', slotWithoutPreferredComponents, ir),
  ]
}
```

This mirrors the partial-failure semantics applied to emitters in `runEmitters`.

---

### WR-06: `serializeCjs` round-trips functions via `fn.toString()` — broken for any function with a closure

**File:** `packages/cli/src/serialize/serializeCjs.ts:55-57`

**Issue:** `(value as () => unknown).toString()` produces the source text of the function declaration. If a user later edits `defaultSdConfig` to include `filter: (token) => allowedTags.has(token.tag)` where `allowedTags` is a module-scope binding, `toString()` emits `(token) => allowedTags.has(token.tag)` — but the re-evaluated `.cjs` file has no `allowedTags` in scope, so the function fails at runtime when SD invokes the filter.

The current `defaultSdConfig` has no functions, so the path is unreachable today. But the comment claims function support is supplied for "Phase 6 D6-16's eventual filter callback addition", which would expose the latent bug as soon as anyone adds a closure-bearing default.

**Fix:** Either drop the function branch (return `'null'` and document that `defaultSdConfig` MUST be closure-free), or document the closure restriction loudly in the function header AND add a runtime check that throws when `fn.toString()` references identifiers that wouldn't be in scope. Pragmatic choice: drop the path until it's actually needed, and add a comment indicating that adding a function value to `defaultSdConfig` requires re-evaluating the round-trip.

---

### WR-07: `init` action accesses `cmd.parent?.opts()` indirection but does NOT plumb `--config`; `init`'s value of `--config` is silently ignored

**File:** `packages/cli/src/commands/init.ts:141-163`

**Issue:** The root program declares `-c, --config <path>` as a global option (`runCli.ts:41`). `pull` and `validate` action handlers correctly read `cmd.parent?.opts().config` and forward it to their respective `runPull`/`runValidate` calls. **`init`** does NOT do this — its action handler signature is `(options: { force?: boolean })` (no `cmd` parameter), and `runInit` is called with `{ cwd: process.cwd(), force: options.force }` only. There is no `configOverride` plumbed to `init` (which is fine because `init` doesn't load config), BUT users who run `designspec --config ./alt.config.ts init --force` get NO indication that `--config` was useless here. Not fatal, but it violates the principle of least surprise: `--config` is documented as a "top-level option, available on all subcommands" (CONTEXT D7-10), but it's silently inert for `init`.

**Fix:** Either:
- Document explicitly in the `init` description that `--config` has no effect, OR
- Have the root program's `--config` option attach only to commands that consume it (commander v14 supports per-subcommand option declarations), OR
- Make `init` warn to stderr when invoked with `--config`, since it cannot possibly use it.

---

## Info

### IN-01: `buildManifest`'s `previous` parameter is read but never used

**File:** `packages/cli/src/manifest/buildManifest.ts:27-28, 70-88`

**Issue:** The `BuildManifestInput.previous` field is documented as "Currently unused — bucket assignment compares previousIr ↔ ir. Reserved for future schema-evolution paths." `pull.ts:213` still calls `readPreviousManifest(configDir)` to populate it, paying the disk read for nothing. The dead parameter accumulates over time and confuses readers.

**Fix:** Drop the `previous` parameter (and the `readPreviousManifest` call from `pull.ts`) until a real consumer materializes. Re-introduce when needed. Strict YAGNI.

---

### IN-02: `runEmitters.test.ts` line 16 cast `as unknown as Ir` masks a missing `Ir.source` field

**File:** `packages/cli/src/runEmitters.test.ts:16`

**Issue:** `const fakeIr = { source: undefined, components: [], tokens: [] } as unknown as Ir`. The canonical `Ir.source` is REQUIRED (`packages/core/src/ir/types.ts:18-30`), but the test bypasses TypeScript via the double-cast. If the IR contract evolves (e.g., a new required field), this test won't surface the mismatch.

**Fix:** Build a real minimal `Ir` from a fixture or factory; reserve `as unknown as` casts for test cases explicitly exercising malformed input.

---

### IN-03: `pull.ts` resolves `fileId` to literal string `'unknown'` as fallback — sentinel pollutes the manifest

**File:** `packages/cli/src/commands/pull.ts:265`

**Issue:** When `fileId` cannot be resolved (which is "always" in production today per CR-01), the manifest writer stamps `source.fileId: 'unknown'`. `'unknown'` is a magic string that every downstream consumer (AI agents, CI tools) must recognize as "no fileId available". Better: omit the field, OR throw a clear error when the source is `'figma'` but `fileId` cannot be derived.

**Fix:** After CR-01 is resolved, remove the sentinel. If a non-Figma source ever lands in v2, `manifest.source.kind` should be `'figma' | 'other'` and `fileId` should be optional rather than mandatory-string-with-sentinel.

---

### IN-04: `decorateWithFigmaUrl` shadows the typed `figmaUrl` field unconditionally

**File:** `packages/cli/src/commands/validate.ts:96-104`

**Issue:** When an Issue arrives with `location.figmaUrl` already set (e.g., a future check pre-builds it), the decorator unconditionally overwrites it with the CLI's own format. This is currently safe because no upstream code sets `figmaUrl`, but the LoggerWithCapture comment line 69 explicitly says `figmaUrl` is whitelisted-out. Should an upstream consumer ever provide a different deep-link format (e.g., `https://www.figma.com/design/...`), the CLI silently rewrites it.

**Fix:** Preserve any existing `figmaUrl`:

```ts
return {
  ...issue,
  location: {
    ...issue.location,
    figmaUrl: issue.location?.figmaUrl ?? buildFigmaUrl(fileId, nodeId),
  },
}
```

---

### IN-05: `figmaUrl` builder uses deprecated `/file/` URL format

**File:** `packages/cli/src/validate/figmaUrl.ts:19-21`

**Issue:** Modern Figma URLs use the `/design/<id>/<name>?node-id=<encoded>` format; `/file/<id>/?node-id=<encoded>` still works as a redirect but is the older form. `docs/technical-spec.md:406` apparently locks the older format, so this is per-spec, but it's worth flagging for the next docs/spec revision.

**Fix:** Out of scope for this phase (locked by spec). Track for post-v1 refresh.

---

### IN-06: `cli.ts` is a one-line re-export but adds an indirection layer the bin shim must follow

**File:** `packages/cli/src/cli.ts`

**Issue:** `cli.ts` only re-exports `buildProgram` and `main` from `runCli.ts`. The header explains why (tsup needs an explicit entry; bin should not import from `runCli.ts` directly). The structure is fine, but the indirection adds one more file to maintain. If tsup ever supports re-pointing entries, the indirection becomes unnecessary.

**Fix:** Document the indirection's expiration condition — when can `runCli.ts` be renamed to `cli.ts`? Consider doing the rename now and exposing `main` from a single file.

---

## CODE REVIEW COMPLETE
