import { fc, it } from '@fast-check/vitest';
import {
  builtInRelations,
  getPrimitiveRelation,
  isBuiltInRelation,
  isPrimitiveTagArgument,
} from '@justify/core';
import { describe, expect } from 'vitest';

const builtInSet = new Set<string>(builtInRelations);

describe('isBuiltInRelation', () => {
  it('should accept prim_neq', () => {
    expect(isBuiltInRelation('prim_neq')).toBe(true);
  });

  it('should accept prim_not_con', () => {
    expect(isBuiltInRelation('prim_not_con')).toBe(true);
  });

  it('should reject unknown relation identifiers', () => {
    expect(isBuiltInRelation('equal')).toBe(false);
  });

  it('should reject inherited Object prototype keys', () => {
    expect(isBuiltInRelation('toString')).toBe(false);
    expect(isBuiltInRelation('constructor')).toBe(false);
    expect(isBuiltInRelation('__proto__')).toBe(false);
  });

  it.prop([fc.string()])('should match membership in builtInRelations', id => {
    expect(isBuiltInRelation(id)).toBe(builtInSet.has(id));
  });
});

describe('getPrimitiveRelation', () => {
  it('should return metadata for prim_neq', () => {
    const metadata = getPrimitiveRelation('prim_neq');

    expect(metadata).toEqual({
      arguments: ['a', 'b'],
      tagArgumentIndex: null,
      texDefinition: String.raw`#1 \neq #2`,
      ruleLabel: String.raw`$\!\neq\!$`,
    });
  });

  it('should return metadata for prim_not_con', () => {
    const metadata = getPrimitiveRelation('prim_not_con');

    expect(metadata).toEqual({
      arguments: ['tag', 'term'],
      tagArgumentIndex: 0,
      texDefinition: String.raw`#2 \not\equiv #1`,
      ruleLabel: String.raw`$\!\not\equiv\!$`,
    });
  });

  it('should return undefined for unknown relation identifiers', () => {
    expect(getPrimitiveRelation('equal')).toBeUndefined();
  });

  it('should return undefined for inherited Object prototype keys', () => {
    expect(getPrimitiveRelation('toString')).toBeUndefined();
  });

  it.prop([fc.string().filter(id => !builtInSet.has(id))])(
    'should return undefined for any non-built-in identifier',
    id => {
      expect(getPrimitiveRelation(id)).toBeUndefined();
    },
  );
});

describe('isPrimitiveTagArgument', () => {
  it('should treat index 0 of prim_not_con as a tag argument', () => {
    expect(isPrimitiveTagArgument('prim_not_con', 0)).toBe(true);
  });

  it('should treat index 1 of prim_not_con as not a tag argument', () => {
    expect(isPrimitiveTagArgument('prim_not_con', 1)).toBe(false);
  });

  it('should treat prim_neq arguments as not tag arguments', () => {
    expect(isPrimitiveTagArgument('prim_neq', 0)).toBe(false);
    expect(isPrimitiveTagArgument('prim_neq', 1)).toBe(false);
  });

  it('should return false for unknown relations without throwing', () => {
    expect(isPrimitiveTagArgument('unknown_relation', 0)).toBe(false);
  });

  it.prop([fc.integer()])('should treat only index 0 as a tag argument for prim_not_con', index => {
    expect(isPrimitiveTagArgument('prim_not_con', index)).toBe(index === 0);
  });

  it.prop([fc.integer()])('should never treat any index as a tag argument for prim_neq', index => {
    expect(isPrimitiveTagArgument('prim_neq', index)).toBe(false);
  });

  it.prop([fc.string().filter(id => !builtInSet.has(id)), fc.integer()])(
    'should return false for any non-built-in relation and index',
    (relation, index) => {
      expect(isPrimitiveTagArgument(relation, index)).toBe(false);
    },
  );
});
