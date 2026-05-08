/**
 * Convert a component name to a kebab-case filename (D5-12, T-5-03).
 *
 * Algorithm (D5-12):
 *   1. Insert `-` before uppercase letters that follow a lowercase letter (PascalCase splits).
 *   2. Insert `-` before uppercase letters that precede a lowercase and follow an uppercase
 *      (acronym handling: HTMLParser → HTML-Parser, IconStar → Icon-Star).
 *   3. Lowercase the entire string.
 *   4. Replace any character not in `[a-z0-9-]` with `-`.
 *   5. Collapse repeated `-` runs.
 *   6. Trim leading/trailing `-`.
 *
 * T-5-03 (path-traversal hardening): step 4 is the structural mitigation — any
 * `/`, `\`, `..`, null byte, or other path-meaningful character is rewritten to
 * `-`. The output is guaranteed `[a-z0-9-]*`; the writer joins it onto an
 * absolute outDir with `path.join`, and a kebab in `[a-z0-9-]*` cannot escape
 * that directory.
 *
 * Empty result: when sanitization removes every character (e.g. `___` → `''`),
 * we return the empty string. The writer treats `''` as an error Issue and
 * skips the file — caller's responsibility, not this function's.
 *
 * Non-ASCII: D5-12 default — replace with `-`. Future revision may upgrade to
 * Unicode-aware behavior via `transforms.rename`.
 */
export function toKebabCase(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2') // step 1
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2') // step 2
    .toLowerCase() // step 3
    .replace(/[^a-z0-9-]+/g, '-') // step 4
    .replace(/-{2,}/g, '-') // step 5
    .replace(/^-+|-+$/g, '') // step 6
}
