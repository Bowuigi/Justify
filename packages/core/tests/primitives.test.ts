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
  it.each(['prim_neq', 'prim_not_con'])('should accept %s', id => {
    expect(isBuiltInRelation(id)).toBe(true);
  });

  it.each(['equal', 'toString', 'constructor', '__proto__'])('should reject %s', id => {
    expect(isBuiltInRelation(id)).toBe(false);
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

  it.each(['equal', 'toString', 'constructor', '__proto__', 'hasOwnProperty'])(
    'should return undefined for %s',
    id => {
      expect(getPrimitiveRelation(id)).toBeUndefined();
    },
  );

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

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0.5, -0.5])(
    'should return false for non-integer index %s on prim_not_con',
    index => {
      expect(isPrimitiveTagArgument('prim_not_con', index)).toBe(false);
    },
  );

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
