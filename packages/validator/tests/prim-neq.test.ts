import { fc, it } from '@fast-check/vitest';
import type { Query, System, SystemRelationRulePremise, Term } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  drvLit,
  drvVar,
  drvZero,
  emptyConstraints,
  invalidIdArb,
  makePairRelation,
  makeQuery,
  makeQueryResult,
  makeRule,
  makeValueSystem,
  ref,
  repeatZero,
} from './fixtures.ts';

fc.configureGlobal({ seed: 2026 });

function makeNeqSystem(premises: Array<SystemRelationRulePremise>): System {
  return makeValueSystem({
    different: makePairRelation({
      rules: [
        makeRule({
          variables: { left: 'l', right: 'r' },
          patterns: { left: ref('left'), right: ref('right') },
          premises,
        }),
      ],
    }),
  });
}

function makeNeqQuery(relation: string, args: Array<Term>): Query {
  return makeQuery({ relation, args, variables: { left: 'l', right: 'r' } });
}

const validSystem = makeNeqSystem([{ relation: 'prim_neq', args: [ref('left'), ref('right')] }]);

describe('prim_neq premises', () => {
  it('should validate a system with a two-argument prim_neq premise', () => {
    expect(validSystem).toBeAValidSystem();
  });

  it.each([0, 1])('should reject a premise with %i arguments', count => {
    const invalid = makeNeqSystem([{ relation: 'prim_neq', args: repeatZero(count) }]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-M' });
  });

  it.each([3, 4, 5, 6])('should reject a premise with %i arguments', count => {
    const invalid = makeNeqSystem([{ relation: 'prim_neq', args: repeatZero(count) }]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-E' });
  });

  it('should still reject an undefined relation in a premise', () => {
    const invalid = makeNeqSystem([{ relation: 'missing', args: [ref('left'), ref('right')] }]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'ODR-P' });
  });
});

describe('prim_neq queries', () => {
  it('should accept a query with two terms', () => {
    expect(validSystem).toHaveAValidQuery(makeNeqQuery('prim_neq', [ref('left'), ref('right')]));
  });

  it.each([0, 1])('should reject a query with %i arguments', count => {
    const query = makeNeqQuery('prim_neq', repeatZero(count));

    expect(validSystem).toBeAQueryReturningValidationErrors(query, { code: 'CAC-M' });
  });

  it.each([3, 4, 5, 6])('should reject a query with %i arguments', count => {
    const query = makeNeqQuery('prim_neq', repeatZero(count));

    expect(validSystem).toBeAQueryReturningValidationErrors(query, { code: 'CAC-E' });
  });

  it('should still reject an undefined relation in a query', () => {
    const query = makeNeqQuery('missing', [ref('left'), ref('right')]);

    expect(validSystem).toBeAQueryReturningValidationErrors(query, { code: 'ODR-Q' });
  });
});

describe('reserved prim_neq relation and constraints', () => {
  it('should reject a system relation named prim_neq', () => {
    const reserved = makeValueSystem({ prim_neq: makePairRelation() });

    expect(reserved).toBeASystemReturningValidationErrors({ code: 'ODR-R' });
  });

  it('should accept valid constraint terms', () => {
    const result = makeQueryResult({
      constraints: { ...emptyConstraints(), neq: [{ a: drvZero, b: drvVar('right') }] },
    });

    expect(validSystem).toHaveAValidQueryResult(result);
  });

  it.prop([invalidIdArb])('should reject an invalid constraint identifier', badId => {
    const result = makeQueryResult({
      constraints: { ...emptyConstraints(), neq: [{ a: drvLit(badId), b: drvZero }] },
    });

    expect(validSystem).toBeAQueryResultReturningValidationErrors(result, { code: 'VI-I' });
  });
});
