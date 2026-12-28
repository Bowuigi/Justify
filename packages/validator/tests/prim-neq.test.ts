import { it } from '@fast-check/vitest';
import type { Query, System, SystemRelationRulePremise, Term } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  drvLit,
  drvVar,
  drvZero,
  emptyConstraints,
  expectedDiagnostic,
  invalidIdArb,
  invalidIdDiagnostic,
  makePairRelation,
  makeQuery,
  makeQueryResult,
  makeRule,
  makeValueSystem,
  ref,
  repeatZero,
} from './fixtures.ts';

const primNeqExpectedHint = [
  'Expected ',
  'arguments: ',
  { style: 'correct' as const, text: 'a' },
  ' or ',
  { style: 'correct' as const, text: 'b' },
];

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

    expect(invalid).toBeASystemReturningValidationErrors([
      expectedDiagnostic(
        'CAC-M',
        ['Missing arguments in relation call'],
        [primNeqExpectedHint],
        ['system', 'relations', 'different', 'rules', 'base', 'premises', 0],
      ),
    ]);
  });

  it.each([3, 4, 5, 6])('should reject a premise with %i arguments', count => {
    const invalid = makeNeqSystem([{ relation: 'prim_neq', args: repeatZero(count) }]);

    // Suspected bug: CAC-E prints err.expectedArgumentIds after "Extra ".
    expect(invalid).toBeASystemReturningValidationErrors([
      expectedDiagnostic(
        'CAC-E',
        [
          'Extra ',
          'arguments: ',
          { style: 'correct', text: 'a' },
          ' or ',
          { style: 'correct', text: 'b' },
        ],
        [primNeqExpectedHint],
        ['system', 'relations', 'different', 'rules', 'base', 'premises', 0],
      ),
    ]);
  });

  it('should still reject an undefined relation in a premise', () => {
    const invalid = makeNeqSystem([{ relation: 'missing', args: [ref('left'), ref('right')] }]);

    expect(invalid).toBeASystemReturningValidationErrors([
      expectedDiagnostic(
        'ODR-P',
        ['Undefined relation in premise: ', { style: 'error', text: 'missing' }],
        [['Expected ', 'relation: ', { style: 'correct', text: 'different' }]],
        ['system', 'relations', 'different', 'rules', 'base', 'premises', 0],
        ['system', 'relations'],
      ),
    ]);
  });
});

describe('prim_neq queries', () => {
  it('should accept a query with two terms', () => {
    expect(validSystem).toHaveAValidQuery(makeNeqQuery('prim_neq', [ref('left'), ref('right')]));
  });

  it.each([0, 1])('should reject a query with %i arguments', count => {
    const query = makeNeqQuery('prim_neq', repeatZero(count));

    expect(validSystem).toBeAQueryReturningValidationErrors(query, [
      expectedDiagnostic(
        'CAC-M',
        ['Missing arguments in relation call'],
        [primNeqExpectedHint],
        ['query'],
      ),
    ]);
  });

  it.each([3, 4, 5, 6])('should reject a query with %i arguments', count => {
    const query = makeNeqQuery('prim_neq', repeatZero(count));

    // Suspected bug: CAC-E prints err.expectedArgumentIds after "Extra ".
    expect(validSystem).toBeAQueryReturningValidationErrors(query, [
      expectedDiagnostic(
        'CAC-E',
        [
          'Extra ',
          'arguments: ',
          { style: 'correct', text: 'a' },
          ' or ',
          { style: 'correct', text: 'b' },
        ],
        [primNeqExpectedHint],
        ['query'],
      ),
    ]);
  });

  it('should still reject an undefined relation in a query', () => {
    const query = makeNeqQuery('missing', [ref('left'), ref('right')]);

    expect(validSystem).toBeAQueryReturningValidationErrors(query, [
      expectedDiagnostic(
        'ODR-Q',
        ['Undefined relation in query: ', { style: 'error', text: 'missing' }],
        [['Expected ', 'relation: ', { style: 'correct', text: 'different' }]],
        ['query'],
        ['system', 'relations'],
      ),
    ]);
  });
});

describe('reserved prim_neq relation and constraints', () => {
  it('should reject a system relation named prim_neq', () => {
    const reserved = makeValueSystem({ prim_neq: makePairRelation() });

    expect(reserved).toBeASystemReturningValidationErrors([
      expectedDiagnostic(
        'ODR-R',
        ['Cannot define relation named ', { style: 'error', text: 'prim_neq' }, ', name reserved'],
        [],
        ['system', 'relations', 'prim_neq'],
      ),
    ]);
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

    expect(validSystem).toBeAQueryResultReturningValidationErrors(result, [
      invalidIdDiagnostic(badId, ['query-result', 0, 'constraints', 'neq', 0, 'a']),
    ]);
  });
});
