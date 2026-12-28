import { describe, expect, it } from 'vitest';

import {
  drvLit,
  drvZero,
  emptyConstraints,
  makeQuery,
  makeQueryResult,
  makeRelation,
  makeRule,
  makeValueSystem,
  zeroTerm,
} from './fixtures.ts';

const validSystem = makeValueSystem({ is_zero: makeRelation({ rules: [] }) });
const multiErrorSystem = makeValueSystem({
  broken: makeRelation({
    arguments: [{ from: 'missing_cat', id: 'item', tex: 'v' }],
    rules: [
      makeRule({
        rule: { id: 'bad', tex: 'Bad' },
        variables: {},
        premises: [{ relation: 'missing_rel', args: [] }],
      }),
    ],
  }),
});

describe('validator system matchers', () => {
  it('should validate a valid system and reject empty error lists', () => {
    expect(validSystem).toBeAValidSystem();
    expect(validSystem).not.toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    expect(() => {
      expect(validSystem).toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    }).toThrow();
  });

  it('should match one error among multiple errors in a system', () => {
    expect(multiErrorSystem).not.toBeAValidSystem();
    expect(multiErrorSystem).toBeASystemReturningValidationErrors({ code: 'ODR-P' });
    expect(multiErrorSystem).toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    expect(multiErrorSystem).not.toBeASystemReturningValidationErrors({ code: 'CAC-M' });
    expect(() => {
      expect(multiErrorSystem).toBeASystemReturningValidationErrors({ code: 'CAC-M' });
    }).toThrow();
  });

  it('should support exact array matching so extra or duplicate errors cannot slip past', () => {
    expect(multiErrorSystem).toBeASystemReturningValidationErrors([
      { code: 'ODS-S' },
      { code: 'ODR-P' },
    ]);
    expect(multiErrorSystem).not.toBeASystemReturningValidationErrors([{ code: 'ODR-P' }]);
    expect(multiErrorSystem).not.toBeASystemReturningValidationErrors([
      { code: 'ODR-P' },
      { code: 'ODR-P' },
    ]);
    expect(validSystem).toBeASystemReturningValidationErrors([]);
  });

  it('should include received and expected details in failure and .not. messages', () => {
    expect(() => {
      expect(validSystem).not.toBeAValidSystem();
    }).toThrow(/received none/);
    expect(() => {
      expect(multiErrorSystem).not.toBeASystemReturningValidationErrors({ code: 'ODR-P' });
    }).toThrow(/ODR-P/);
  });
});

describe('validator query and result matchers', () => {
  const validQuery = makeQuery({ relation: 'is_zero', args: [zeroTerm], variables: {} });
  const invalidQuery = makeQuery({ relation: 'missing_rel', args: [], variables: {} });
  const validQueryResult = makeQueryResult();
  const invalidQueryResult = makeQueryResult({
    constraints: { ...emptyConstraints(), neq: [{ a: drvLit('Not Valid'), b: drvZero }] },
  });

  it('should validate valid query and query result', () => {
    expect(validSystem).toHaveAValidQuery(validQuery);
    expect(validSystem).toHaveAValidQueryResult(validQueryResult);
  });

  it('should match query validation errors and reject partial mismatches', () => {
    expect(validSystem).not.toHaveAValidQuery(invalidQuery);
    expect(validSystem).toBeAQueryReturningValidationErrors(invalidQuery, { code: 'ODR-Q' });
    expect(validSystem).not.toBeAQueryReturningValidationErrors(validQuery, { code: 'ODR-Q' });
    expect(validSystem).not.toBeAQueryReturningValidationErrors(invalidQuery, { code: 'CAC-M' });
  });

  it('should match query-result validation errors and reject partial mismatches', () => {
    expect(validSystem).not.toHaveAValidQueryResult(invalidQueryResult);
    expect(validSystem).toBeAQueryResultReturningValidationErrors(invalidQueryResult, {
      code: 'VI-I',
    });
    expect(validSystem).not.toBeAQueryResultReturningValidationErrors(validQueryResult, {
      code: 'VI-I',
    });
    expect(validSystem).not.toBeAQueryResultReturningValidationErrors(invalidQueryResult, {
      code: 'CAC-M',
    });
  });
});
