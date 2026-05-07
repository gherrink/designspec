/**
 * Compile-time type-equality assertion helper.
 *
 * Failures surface as `error TS2322: Type 'true' is not assignable to type 'false'.`
 * during `pnpm typecheck` — RESEARCH.md Pattern 4 Approach B.
 *
 * Used in `tests/types/ir-types.test.ts` and `tests/types/config-types.test.ts`
 * to assert `Equals<z.infer<typeof Schema>, T>` for each IR root and Config.
 */
export type Equals<A, B>
  = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
