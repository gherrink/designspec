/**
 * serializeFrontmatter — wraps yaml.stringify with the locked option set (D5-05)
 * and the four-group key-order comparator (D5-05 + keyOrder.ts).
 *
 * Determinism (D5-06): the option set is documented + locked. The pin
 * `yaml: ~2.8.0` (package.json) prevents minor-version drift; an end-to-end
 * Buffer.equals test in tests/determinism.test.ts catches any patch-version
 * surprise.
 *
 * Pitfall 7: `directives: false` ensures no leading `---` document marker —
 * the writer adds its own `---\n...---\n` wrapper.
 */
import { stringify } from 'yaml'
import { keyOrderComparator } from './keyOrder.js'

export function serializeFrontmatter(value: unknown): string {
  return stringify(value, {
    sortMapEntries: keyOrderComparator,
    lineWidth: 0,
    defaultStringType: 'PLAIN',
    defaultKeyType: 'PLAIN',
    directives: false,
    nullStr: 'null',
  })
}
