/**
 * Built-in primitives. Kept here as a single source of truth for types
 */

export const builtInRelations = ['prim_neq', 'prim_not_con'] as const;

export type PrimitiveRelationId = (typeof builtInRelations)[number];

export interface PrimitiveRelationMetadata {
  readonly arguments: ReadonlyArray<string>;
  readonly tagArgumentIndex: number | null;
  readonly texDefinition: string;
  readonly ruleLabel: string;
}

const primitiveRelations: Readonly<Record<PrimitiveRelationId, PrimitiveRelationMetadata>> = {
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

export function isBuiltInRelation(id: string): id is PrimitiveRelationId {
  return Object.hasOwn(primitiveRelations, id);
}

export function getPrimitiveRelation(id: string): PrimitiveRelationMetadata | undefined {
  return isBuiltInRelation(id) ? primitiveRelations[id] : undefined;
}

/**
 * Reports whether argument `index` of relation `relation` is a primitive constructor-tag argument
 * (must be a nullary constructor in validation and is rendered differently)
 *
 * Returns `false` for unknown relations and out-of-range indices without reporting an error
 */
export function isPrimitiveTagArgument(relation: string, index: number): boolean {
  return getPrimitiveRelation(relation)?.tagArgumentIndex === index;
}
