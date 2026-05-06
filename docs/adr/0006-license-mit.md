# ADR-0006: MIT license

**Status:** Accepted
**Date:** 2026-05-06

## Context

`designspec` is published as open source. The license choice affects who can use it, how, and whether they can build commercial products on top.

## Options Considered

1. **MIT** — permissive, short, well understood, no patent grant.
2. **Apache 2.0** — permissive with explicit patent grant and contributor terms; longer text.
3. **MPL 2.0** — weak copyleft; modifications to MPL files must be shared, but the license is per-file.
4. **AGPL** — strong copyleft; would limit adoption for commercial users, including agencies.
5. **Functional Source License (FSL) / BSL** — source-available with delayed open-source conversion. Increasingly popular but unfamiliar to many developers and limits adoption.

## Decision

**MIT** for v1.

## Consequences

### Positive

- Maximum compatibility with downstream usage, including commercial products and closed-source projects.
- Familiar to virtually every developer; no friction at adoption.
- Short text, easy to comply with.
- Compatible with the dependency tree we are building on (Style Dictionary, Node ecosystem).

### Negative

- No patent grant. If we expect to attract corporate contributors who care about patent protection, Apache 2.0 might be friendlier. For a tool of this scope, low risk.
- No reciprocity: a company can fork, build a commercial SaaS on top, and never contribute back. Acceptable for a tool intended to lower a friction point in a workflow rather than to be the workflow.

### Neutral

- License decision can be revisited at the next major version with a new ADR. Existing releases retain MIT.

## References

- MIT license text: https://opensource.org/license/mit/
- Choosealicense.com: https://choosealicense.com/
