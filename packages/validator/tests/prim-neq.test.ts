import type {
  Query,
  QueryResult,
  QueryResultSolutionConstraintsNeq,
  System,
  SystemRelation,
  SystemRelationRulePremise,
  Term,
} from '@justify/core';
import { describe, expect, it } from 'vitest';

import {
  drvVar,
  drvZero,
  emptyConstraints,
  makeRule,
  makeValueSystem,
  ref,
  zeroTerm,
} from './fixtures.ts';

function neqPremise(args: Array<Term>): SystemRelationRulePremise {
  return { relation: 'prim_neq', args };
}

function differentRelation(premises: Array<SystemRelationRulePremise>): SystemRelation {
  return {
    description: 'Two different values',
    tex_parts: [],
    fixity: 'none',
    arguments: [
      { from: 'value', id: 'left', tex: 'l' },
      { from: 'value', id: 'right', tex: 'r' },
    ],
    rules: [
      makeRule({
        rule: { id: 'diff', tex: 'Diff' },
        variables: { left: 'l', right: 'r' },
        patterns: { left: ref('left'), right: ref('right') },
        premises,
      }),
    ],
  };
}

function makeNeqSystem(premises: Array<SystemRelationRulePremise>): System {
  return makeValueSystem({ different: differentRelation(premises) });
}

function makeNeqQuery(relation: string, args: Array<Term>): Query {
  return {
    relation,
    args,
    max_results: 1,
    variables: { left: 'l', right: 'r' },
    literals: {},
  };
}

function makeNeqQueryResult(constraint: QueryResultSolutionConstraintsNeq): QueryResult {
  return {
    count: 1,
    solutions: [{ variables: {}, constraints: { ...emptyConstraints(), neq: [constraint] } }],
  };
}

describe('prim_neq premises', () => {
  it('should validate a system with a two-argument prim_neq premise', () => {
    const system = makeNeqSystem([neqPremise([ref('left'), ref('right')])]);

    expect(system).toBeAValidSystem();
  });

  it('should reject a premise with too few arguments', () => {
    const invalid = makeNeqSystem([neqPremise([ref('left')])]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-M' });
  });

  it('should reject a premise with too many arguments', () => {
    const invalid = makeNeqSystem([neqPremise([ref('left'), ref('right'), zeroTerm])]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'CAC-E' });
  });

  it('should still reject an undefined relation in a premise', () => {
    const invalid = makeNeqSystem([{ relation: 'missing', args: [ref('left'), ref('right')] }]);

    expect(invalid).toBeASystemReturningValidationErrors({ code: 'ODR-P' });
  });
});

describe('prim_neq queries', () => {
  const system = makeNeqSystem([neqPremise([ref('left'), ref('right')])]);

  it('should accept a query with two terms', () => {
    const query = makeNeqQuery('prim_neq', [ref('left'), ref('right')]);

    expect(system).toHaveAValidQuery(query);
  });

  it('should reject a query with too few arguments', () => {
    const query = makeNeqQuery('prim_neq', [ref('left')]);

    expect(system).toBeAQueryReturningValidationErrors(query, { code: 'CAC-M' });
  });

  it('should reject a query with too many arguments', () => {
    const query = makeNeqQuery('prim_neq', [ref('left'), ref('right'), zeroTerm]);

    expect(system).toBeAQueryReturningValidationErrors(query, { code: 'CAC-E' });
  });

  it('should still reject an undefined relation in a query', () => {
    const query = makeNeqQuery('missing', [ref('left'), ref('right')]);

    expect(system).toBeAQueryReturningValidationErrors(query, { code: 'ODR-Q' });
  });
});

describe('reserved prim_neq relation name', () => {
  it('should reject a system relation named prim_neq', () => {
    const reserved = makeNeqSystem([]);
    reserved.relations.prim_neq = differentRelation([]);

    expect(reserved).toBeASystemReturningValidationErrors({ code: 'ODR-R' });
  });
});

describe('prim_neq constraints in query results', () => {
  const system = makeNeqSystem([neqPremise([ref('left'), ref('right')])]);

  it('should accept valid constraint terms', () => {
    const queryResult = makeNeqQueryResult({ a: drvZero, b: drvVar('right') });

    expect(system).toHaveAValidQueryResult(queryResult);
  });

  it('should reject an invalid constraint identifier', () => {
    const queryResult = makeNeqQueryResult({
      a: { is: 'lit', id: 'Not Valid' },
      b: drvZero,
    });

    expect(system).toBeAQueryResultReturningValidationErrors(queryResult, { code: 'VI-I' });
  });
});
