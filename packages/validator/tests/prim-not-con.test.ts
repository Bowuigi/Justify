import type {
  Query,
  QueryResult,
  QueryResultSolutionConstraintsNotCon,
  System,
  SystemRelation,
  SystemRelationRulePremise,
  Term,
} from '@justify/core';
import { describe, expect, it } from 'vitest';

import { con, emptyConstraints, makeRule, makeValueSystem, ref, zeroTerm } from './fixtures.ts';

function notConPremise(args: Array<Term>): SystemRelationRulePremise {
  return { relation: 'prim_not_con', args };
}

function tagPremise(tag: Term): SystemRelationRulePremise {
  return notConPremise([tag, ref('item')]);
}

function notZeroRelation(premises: Array<SystemRelationRulePremise>): SystemRelation {
  return {
    description: 'A value that is not zero',
    tex_parts: [],
    fixity: 'none',
    arguments: [{ from: 'value', id: 'item', tex: 'v' }],
    rules: [makeRule({ rule: { id: 'not_zero_rule', tex: 'NotZero' }, premises })],
  };
}

function makeNotZeroSystem(premises: Array<SystemRelationRulePremise>): System {
  return makeValueSystem({ not_zero: notZeroRelation(premises) });
}

function makeNotZeroQuery(relation: string, args: Array<Term>): Query {
  return {
    relation,
    args,
    max_results: 1,
    variables: { item: 'v' },
    literals: {},
  };
}

function makeNotZeroQueryResult(constraint: QueryResultSolutionConstraintsNotCon): QueryResult {
  return {
    count: 1,
    solutions: [{ variables: {}, constraints: { ...emptyConstraints(), not_con: [constraint] } }],
  };
}

describe('prim_not_con premise arguments', () => {
  it('should validate a system with a prim_not_con premise', () => {
    expect(makeNotZeroSystem([tagPremise(zeroTerm)])).toBeAValidSystem();
  });

  it('should reject a premise with one argument', () => {
    const invalid = makeNotZeroSystem([notConPremise([zeroTerm])]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-M' });
  });

  it('should reject a premise with three arguments', () => {
    const invalid = makeNotZeroSystem([notConPremise([zeroTerm, ref('item'), zeroTerm])]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-E' });
  });
});

describe('prim_not_con premise tags', () => {
  it('should reject a tag that is a ref', () => {
    const invalid = makeNotZeroSystem([tagPremise(ref('item'))]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-T' });
  });

  it('should reject a non-nullary constructor tag with arguments', () => {
    const invalid = makeNotZeroSystem([tagPremise(con('value', 'succ', [zeroTerm]))]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-T' });
    expect(invalid).not.toBeASystemReturningValidationErrors({ code: 'CAC-M' });
  });

  it('should reject a tag with an undefined syntax category', () => {
    const invalid = makeNotZeroSystem([tagPremise(con('missing', 'zero'))]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'ODS-S' });
  });

  it('should reject a tag with an undefined constructor', () => {
    const invalid = makeNotZeroSystem([tagPremise(con('value', 'missing'))]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'ODS-C' });
  });

  it('should reject a tag with an invalid identifier', () => {
    const invalid = makeNotZeroSystem([tagPremise(con('value', 'Bad Tag'))]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'VI-I' });
  });
});

describe('prim_not_con queries', () => {
  const system = makeNotZeroSystem([tagPremise(zeroTerm)]);

  it('should accept a top-level prim_not_con query without an undefined-relation error', () => {
    const query = makeNotZeroQuery('prim_not_con', [zeroTerm, ref('item')]);

    expect(system).toHaveAValidQuery(query);
  });

  it('should reject a query with one argument', () => {
    const query = makeNotZeroQuery('prim_not_con', [zeroTerm]);

    expect(system).toBeAQueryReturningValidationErrors(query, { code: 'CAC-M' });
  });

  it('should reject a query with three arguments', () => {
    const query = makeNotZeroQuery('prim_not_con', [zeroTerm, ref('item'), zeroTerm]);

    expect(system).toBeAQueryReturningValidationErrors(query, { code: 'CAC-E' });
  });

  it('should reject a ref tag in a query', () => {
    const query = makeNotZeroQuery('prim_not_con', [ref('item'), ref('item')]);

    expect(system).toBeAQueryReturningValidationErrors(query, { code: 'CAC-T' });
  });
});

describe('reserved prim_not_con relation name', () => {
  it('should reject a system relation named prim_not_con', () => {
    const reserved = makeNotZeroSystem([]);
    reserved.relations.prim_not_con = notZeroRelation([]);

    expect(reserved).toBeASystemReturningValidationErrors({ code: 'ODR-R' });
  });
});

describe('prim_not_con constraints in query results', () => {
  it('should accept a valid constraint term', () => {
    const queryResult = makeNotZeroQueryResult({
      from: 'value',
      tag: 'zero',
      term: { is: 'con', from: 'value', tag: 'succ', args: [] },
    });

    expect(makeNotZeroSystem([])).toHaveAValidQueryResult(queryResult);
  });

  it('should report an invalid constraint term at the term location', () => {
    const queryResult = makeNotZeroQueryResult({
      from: 'value',
      tag: 'zero',
      term: { is: 'lit', id: 'Bad Id' },
    });

    expect(makeNotZeroSystem([])).toBeAQueryResultReturningValidationErrors(queryResult, {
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
  });
});
