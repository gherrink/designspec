---
"@designspec/figma": patch
---

Fix two bugs in `extractTokenRefs`: (1) duplicate `(property, tokenName)` tuples emitted when multiple descendant nodes within a Component bind the same property+token (now Set-deduped, first-seen order preserved); (2) TEXT-node `fills[0]` bindings were mislabeled `property: 'background'` (now correctly `property: 'color'`; non-TEXT nodes still emit `'background'`). Per ADR-0007 fixed-versioning, this bundles a patch across all 6 packages.
