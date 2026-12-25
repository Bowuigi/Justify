import type { Query, QueryResult, System } from '@justify/core';
import { describe, expect, it } from 'vitest';

const validSystem: System = {
  description: 'Minimal valid system for matcher tests',
  syntax: {
    value: {
      description: 'Values',
      suggestions: ['v'],
      grammar: [
        { id: 'zero', description: 'Zero', tex_parts: ['0'], fixity: 'none', arguments: [] },
      ],
    },
  },
  relations: {
    is_zero: {
      description: 'Checks zero',
      tex_parts: [],
      fixity: 'none',
      arguments: [{ from: 'value', id: 'item', tex: 'v' }],
      rules: [],
    },
  },
};

const multiErrorSystem: System = {
  ...validSystem,
  relations: {
    broken: {
      description: 'Relation with two validation errors',
      tex_parts: [],
      fixity: 'none',
      arguments: [{ from: 'missing_cat', id: 'item', tex: 'v' }],
      rules: [
        {
          rule: { id: 'bad', tex: 'Bad' },
          variables: {},
          literals: {},
          patterns: { item: { is: 'ref', to: 'item' } },
          premises: [{ relation: 'missing_rel', args: [] }],
        },
      ],
    },
  },
};

const validQuery: Query = {
  relation: 'is_zero',
  args: [{ is: 'con', from: 'value', tag: 'zero', args: [] }],
  max_results: 1,
  variables: {},
  literals: {},
};

const invalidQuery: Query = {
  relation: 'missing_rel',
  args: [],
  max_results: 1,
  variables: {},
  literals: {},
};

const validQueryResult: QueryResult = {
  count: 1,
  solutions: [{ variables: {}, constraints: { neq: [], not_con: [] } }],
};

const invalidQueryResult: QueryResult = {
  count: 1,
  solutions: [
    {
      variables: {},
      constraints: {
        neq: [
          {
            a: { is: 'lit', id: 'Not Valid' },
            b: { is: 'con', from: 'value', tag: 'zero', args: [] },
          },
        ],
        not_con: [],
      },
    },
  ],
};

describe('validator custom matchers', () => {
  it('validates valid system, query, and query result', () => {
    expect(validSystem).toBeAValidSystem();
    expect(validSystem).toHaveAValidQuery(validQuery);
    expect(validSystem).toHaveAValidQueryResult(validQueryResult);
  });

  it('rejects empty error lists for toBeASystemReturningValidationErrors', () => {
    expect(validSystem).not.toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    expect(() => {
      expect(validSystem).toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    }).toThrow();
  });

  it('matches one error among multiple errors in a system', () => {
    expect(multiErrorSystem).not.toBeAValidSystem();
    expect(multiErrorSystem).toBeASystemReturningValidationErrors({ code: 'ODR-P' });
    expect(multiErrorSystem).toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    expect(multiErrorSystem).not.toBeASystemReturningValidationErrors({ code: 'CAC-M' });
    expect(() => {
      expect(multiErrorSystem).toBeASystemReturningValidationErrors({ code: 'CAC-M' });
    }).toThrow();
  });

  it('matches query validation errors and rejects partial mismatches', () => {
    expect(validSystem).not.toHaveAValidQuery(invalidQuery);
    expect(validSystem).toBeAQueryReturningValidationErrors(invalidQuery, { code: 'ODR-Q' });
    expect(validSystem).not.toBeAQueryReturningValidationErrors(validQuery, { code: 'ODR-Q' });
    expect(validSystem).not.toBeAQueryReturningValidationErrors(invalidQuery, { code: 'CAC-M' });
  });

  it('matches query-result validation errors and rejects partial mismatches', () => {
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
