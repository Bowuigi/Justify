import { fc, it } from '@fast-check/vitest';
import type { SystemRelationRulePremise, Term } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  con,
  drvCon,
  drvLit,
  emptyConstraints,
  invalidIdArb,
  makeQuery,
  makeQueryResult,
  makeRelation,
  makeSystemWithPremises,
  makeValueSystem,
  ref,
  repeatZero,
  zeroTerm,
} from './fixtures.ts';

fc.configureGlobal({ seed: 2026 });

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

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-M' });
  });

  it.each([3, 4, 5, 6])('should reject a premise with %i arguments', count => {
    const invalid = makeSystemWithPremises([notConPremise(repeatZero(count))]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-E' });
  });
});

describe('prim_not_con premise tags', () => {
  it('should reject a tag that is a ref', () => {
    expect(makeSystemWithPremises([tagPremise(ref('item'))])).toBeASystemReturningValidationErrors({
      code: 'CAC-T',
    });
  });

  it('should reject a non-nullary constructor tag with arguments', () => {
    const invalid = makeSystemWithPremises([tagPremise(con('value', 'succ', [zeroTerm]))]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-T' });
    expect(invalid).not.toBeASystemReturningValidationErrors({ code: 'CAC-M' });
  });

  it('should reject a tag with an undefined syntax category or constructor', () => {
    expect(
      makeSystemWithPremises([tagPremise(con('missing', 'zero'))]),
    ).toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    expect(
      makeSystemWithPremises([tagPremise(con('value', 'missing'))]),
    ).toBeASystemReturningValidationErrors({ code: 'ODS-C' });
  });

  it.prop([invalidIdArb])('should reject a tag with an invalid identifier', badId => {
    const invalid = makeSystemWithPremises([tagPremise(con('value', badId))]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'VI-I' });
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

    expect(validSystem).toBeAQueryReturningValidationErrors(query, { code: 'CAC-M' });
  });

  it.each([3, 4, 5, 6])('should reject a query with %i arguments', count => {
    const query = makeQuery({ relation: 'prim_not_con', args: repeatZero(count) });

    expect(validSystem).toBeAQueryReturningValidationErrors(query, { code: 'CAC-E' });
  });

  it('should reject a ref tag in a query', () => {
    const query = makeQuery({ relation: 'prim_not_con', args: [ref('item'), ref('item')] });

    expect(validSystem).toBeAQueryReturningValidationErrors(query, { code: 'CAC-T' });
  });
});

describe('reserved prim_not_con relation and constraints', () => {
  it('should reject a system relation named prim_not_con', () => {
    const reserved = makeValueSystem({ prim_not_con: makeRelation() });

    expect(reserved).toBeASystemReturningValidationErrors({ code: 'ODR-R' });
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

      expect(validSystem).toBeAQueryResultReturningValidationErrors(result, {
        code: 'VI-I',
        relatedLocations: [
          {
            label: 'In',
            location: {
              is: 'path',
              path: ['query-result', 0, 'constraints', 'not_con', 0, 'term'],
            },
          },
        ],
      });
    },
  );
});
