/**
 * Ordered list of built-in primitive relation identifiers supported by Justify.
 *
 * Exists as a single source of truth so `validator` and `tex-extractor` do not maintain separate
 * hardcoded lists of reserved relation names.
 *
 * Advantages: adding a primitive relation updates the derived `PrimitiveRelationId` union and
 * triggers an exhaustiveness error on `primitiveRelations` until its metadata is provided.
 *
 * Limitations: does not encode runtime semantics (microKanren execution in `inferencer` remains
 * separate).
 */
export const builtInRelations = ['prim_neq', 'prim_not_con'] as const;

export type PrimitiveRelationId = (typeof builtInRelations)[number];

export interface PrimitiveRelationMetadata {
  readonly arguments: ReadonlyArray<string>;
  readonly tagArgumentIndex: number | null;
  readonly texDefinition: string;
  readonly ruleLabel: string;
}

/**
 * Shared metadata table for every built-in primitive relation, keyed by ID.
 *
 * Exists to replace duplicated argument lists, tag-position checks, and TeX definitions across
 * `validator` and `tex-extractor`.
 *
 * Advantages: arity (`arguments.length`), argument names, tag-position checks, and TeX rendering
 * derive from one record with compile-time exhaustiveness.
 *
 * Limitations: models at most one tag argument per primitive relation via `tagArgumentIndex`; if a
 * future primitive takes multiple tag arguments, this field must be widened to a list or
 * per-argument descriptor.
 */
export const primitiveRelations: Readonly<Record<PrimitiveRelationId, PrimitiveRelationMetadata>> =
  {
    prim_neq: {
      arguments: ['a', 'b'],
      tagArgumentIndex: null,
      texDefinition: String.raw`#1 \neq #2`,
      ruleLabel: String.raw`$\!\neq\!$`,
    },
    prim_not_con: {
      arguments: ['tag', 'term'],
      tagArgumentIndex: 0,
      texDefinition: String.raw`#2 \not\equiv #1`,
      ruleLabel: String.raw`$\!\not\equiv\!$`,
    },
  };

/**
 * Type guard checking whether `id` is a reserved built-in primitive relation.
 *
 * Exists so callers can safely test arbitrary user-supplied relation IDs and narrow them to
 * `PrimitiveRelationId` before indexing `primitiveRelations`.
 *
 * Advantages: uses `Object.hasOwn` to avoid false positives from inherited `Object.prototype`
 * property names (such as `toString` or `constructor`).
 *
 * Limitations: checks membership only; does not validate call arguments or relation availability in
 * a given engine version.
 */
export function isBuiltInRelation(id: string): id is PrimitiveRelationId {
  return Object.hasOwn(primitiveRelations, id);
}

/**
 * Returns the metadata record for `id` if it is a built-in primitive relation, or `undefined`
 * otherwise.
 *
 * Exists to give `validator` and `tex-extractor` a prototype-safe lookup instead of direct bracket
 * indexing on a plain object.
 *
 * Advantages: centralizes the `isBuiltInRelation` guard and keeps callers free of `undefined` vs.
 * inherited-property edge cases.
 *
 * Limitations: returns `undefined` for user-defined relations, which callers must still look up in
 * `system.relations`.
 */
export function getPrimitiveRelation(id: string): PrimitiveRelationMetadata | undefined {
  return isBuiltInRelation(id) ? primitiveRelations[id] : undefined;
}

/**
 * Reports whether argument `index` of relation `relation` is a primitive constructor-tag argument
 * (must be a nullary constructor in validation and rendered with `renderPrimitiveTag` in TeX
 * output).
 *
 * Exists to eliminate duplicated `relation === 'prim_not_con' && index === 0` checks in
 * `validator/driver.ts` and `tex-extractor/lib.ts`.
 *
 * Advantages: callers stay agnostic to which primitive relation and argument index carry
 * constructor-tag semantics.
 *
 * Limitations: returns `false` for unknown relations and out-of-range indices without reporting an
 * error; arity validation remains the caller's job.
 */
export function isPrimitiveTagArgument(relation: string, index: number): boolean {
  return getPrimitiveRelation(relation)?.tagArgumentIndex === index;
}
