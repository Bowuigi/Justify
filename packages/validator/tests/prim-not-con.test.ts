import { it } from '@fast-check/vitest';
import type { SystemRelationRulePremise, Term } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  con,
  drvCon,
  drvLit,
  emptyConstraints,
  expectedDiagnostic,
  invalidIdArb,
  invalidIdDiagnostic,
  makeQuery,
  makeQueryResult,
  makeRelation,
  makeSystemWithPremises,
  makeValueSystem,
  ref,
  repeatZero,
  zeroTerm,
} from './fixtures.ts';

const primNotConExpectedHint = [
  'Expected ',
  'arguments: ',
  { style: 'correct' as const, text: 'tag' },
  ' or ',
  { style: 'correct' as const, text: 'term' },
];

const primNotConExtraMessage = [
  'Extra ',
  'arguments: ',
  { style: 'correct' as const, text: 'tag' },
  ' or ',
  { style: 'correct' as const, text: 'term' },
];

const PREM_PATH = ['system', 'relations', 'check', 'rules', 'base', 'premises', 0];
const TAG_PATH = [...PREM_PATH, 'arguments', 0];

function notConPremise(args: Array<Term>): SystemRelationRulePremise {
  return { relation: 'prim_not_con', args };
}

function tagPremise(tag: Term): SystemRelationRulePremise {
  return notConPremise([tag, ref('item')]);
}

const validSystem = makeSystemWithPremises([tagPremise(zeroTerm)]);

describe('prim_not_con premise arguments', () => {
  it('should validate a system with a prim_not_con premise', () => {
    expect(validSystem).toBeAValidSystem();
  });

  it.each([0, 1])('should reject a premise with %i arguments', count => {
    const invalid = makeSystemWithPremises([notConPremise(repeatZero(count))]);

    expect(invalid).toBeASystemReturningValidationErrors([
      expectedDiagnostic(
        'CAC-M',
        ['Missing arguments in relation call'],
        [primNotConExpectedHint],
        PREM_PATH,
      ),
    ]);
  });

  it.each([3, 4, 5, 6])('should reject a premise with %i arguments', count => {
    const invalid = makeSystemWithPremises([notConPremise(repeatZero(count))]);

    // Suspected bug: CAC-E prints err.expectedArgumentIds after "Extra ".
    expect(invalid).toBeASystemReturningValidationErrors([
      expectedDiagnostic('CAC-E', primNotConExtraMessage, [primNotConExpectedHint], PREM_PATH),
    ]);
  });
});

describe('prim_not_con premise tags', () => {
  it('should reject a tag that is a ref', () => {
    expect(makeSystemWithPremises([tagPremise(ref('item'))])).toBeASystemReturningValidationErrors([
      expectedDiagnostic('CAC-T', ['The tag argument must be a nullary constructor'], [], TAG_PATH),
    ]);
  });

  it('should reject a non-nullary constructor tag with arguments', () => {
    const invalid = makeSystemWithPremises([tagPremise(con('value', 'succ', [zeroTerm]))]);

    expect(invalid).toBeASystemReturningValidationErrors([
      expectedDiagnostic('CAC-T', ['The tag argument must be a nullary constructor'], [], TAG_PATH),
    ]);
  });

  it('should reject a tag with an undefined syntax category', () => {
    expect(
      makeSystemWithPremises([tagPremise(con('missing', 'zero'))]),
    ).toBeASystemReturningValidationErrors([
      expectedDiagnostic(
        'ODS-S',
        ['Undefined syntax category ', { style: 'error', text: 'missing' }],
        [['Expected ', 'identifier: ', { style: 'correct', text: 'value' }]],
        TAG_PATH,
        ['system', 'syntax'],
      ),
    ]);
  });

  it('should reject a tag with an undefined constructor', () => {
    expect(
      makeSystemWithPremises([tagPremise(con('value', 'missing'))]),
    ).toBeASystemReturningValidationErrors([
      expectedDiagnostic(
        'ODS-C',
        [
          'Undefined constructor ',
          { style: 'error', text: 'missing' },
          ' in syntax category ',
          { style: 'correct', text: 'value' },
        ],
        [
          [
            'Expected ',
            'any of the following: ',
            { style: 'correct', text: 'zero' },
            ' or ',
            { style: 'correct', text: 'succ' },
          ],
        ],
        TAG_PATH,
        ['system', 'syntax', 'value'],
      ),
    ]);
  });

  it.prop([invalidIdArb])('should reject a tag with an invalid identifier', badId => {
    const invalid = makeSystemWithPremises([tagPremise(con('value', badId))]);

    expect(invalid).toBeASystemReturningValidationErrors(invalidIdDiagnostic(badId, TAG_PATH));
  });
});

describe('prim_not_con queries', () => {
  it('should accept a top-level prim_not_con query without an undefined-relation error', () => {
    expect(validSystem).toHaveAValidQuery(
      makeQuery({ relation: 'prim_not_con', args: [zeroTerm, ref('item')] }),
    );
  });

  it.each([0, 1])('should reject a query with %i arguments', count => {
    const query = makeQuery({ relation: 'prim_not_con', args: repeatZero(count) });

    expect(validSystem).toBeAQueryReturningValidationErrors(query, [
      expectedDiagnostic(
        'CAC-M',
        ['Missing arguments in relation call'],
        [primNotConExpectedHint],
        ['query'],
      ),
    ]);
  });

  it.each([3, 4, 5, 6])('should reject a query with %i arguments', count => {
    const query = makeQuery({ relation: 'prim_not_con', args: repeatZero(count) });

    // Suspected bug: CAC-E prints err.expectedArgumentIds after "Extra ".
    expect(validSystem).toBeAQueryReturningValidationErrors(query, [
      expectedDiagnostic('CAC-E', primNotConExtraMessage, [primNotConExpectedHint], ['query']),
    ]);
  });

  it('should reject a ref tag in a query', () => {
    const query = makeQuery({ relation: 'prim_not_con', args: [ref('item'), ref('item')] });

    expect(validSystem).toBeAQueryReturningValidationErrors(query, [
      expectedDiagnostic(
        'CAC-T',
        ['The tag argument must be a nullary constructor'],
        [],
        ['query', 'args', 0],
      ),
    ]);
  });
});

describe('reserved prim_not_con relation and constraints', () => {
  it('should reject a system relation named prim_not_con', () => {
    const reserved = makeValueSystem({ prim_not_con: makeRelation() });

    expect(reserved).toBeASystemReturningValidationErrors([
      expectedDiagnostic(
        'ODR-R',
        [
          'Cannot define relation named ',
          { style: 'error', text: 'prim_not_con' },
          ', name reserved',
        ],
        [],
        ['system', 'relations', 'prim_not_con'],
      ),
    ]);
  });

  it('should accept a valid constraint term', () => {
    const result = makeQueryResult({
      constraints: {
        ...emptyConstraints(),
        not_con: [{ from: 'value', tag: 'zero', term: drvCon('value', 'succ') }],
      },
    });

    expect(validSystem).toHaveAValidQueryResult(result);
  });

  it.prop([invalidIdArb])(
    'should report an invalid constraint term at the term location',
    badId => {
      const result = makeQueryResult({
        constraints: {
          ...emptyConstraints(),
          not_con: [{ from: 'value', tag: 'zero', term: drvLit(badId) }],
        },
      });

      expect(validSystem).toBeAQueryResultReturningValidationErrors(result, [
        invalidIdDiagnostic(badId, ['query-result', 0, 'constraints', 'not_con', 0, 'term']),
      ]);
    },
  );
});
