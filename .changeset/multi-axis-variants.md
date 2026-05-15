---
"@designspec/core": major
"@designspec/figma": major
"@designspec/mdx": major
"@designspec/style-dictionary": major
"designspec": major
"@designspec/figma-plugin": major
---

Ship true multi-axis variant grouping and fix REST `node.key`-absent collapse.

**BREAKING:** `transforms.groupVariants` and `groupVariantsHelper` now take
`opts.into.axes: AxisSpec[]` (array, length >= 1) instead of the single-axis
`opts.into.axis + opts.into.valueFromName`. Single-axis call sites must
update to `axes: [{ name, axisKey, valueFromName }]`.

**FIX:** Figma REST API returns `key` absent on COMPONENT/COMPONENT_SET
nodes inside `document.children` (the field lives only in
`response.components[nodeId].key` and `response.componentSets[nodeId].key`).
The extractor now resolves `node.key` against both Records at walk-time;
plugin path unaffected (`node.key` already populated).

**REMOVED:** "Multi-axis variant set; secondary axes flattened into notes"
synthesized note and the corresponding "grouped on axis X only" warn —
multi-axis is now the default behaviour and silent on success.
