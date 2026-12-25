import type {
  Query,
  QueryResult,
  QueryResultSolutionConstraintsNotCon,
  System,
  SystemRelation,
  SystemRelationRulePremise,
  Term,
  TermCon,
} from '@justify/core';
import { describe, expect, it } from 'vitest';

import { validateQuery, validateQueryResult, validateSystem } from '../lib.ts';

const FILENAME = '<test>';

function ref(to: string): Term {
  return { is: 'ref', to };
}

function con(from: string, tag: string, args: Array<Term>): TermCon {
  return { is: 'con', from, tag, args };
}

const zero = con('value', 'zero', []);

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
    rules: [
      {
        rule: { id: 'not_zero_rule', tex: 'NotZero' },
        variables: { item: 'v' },
        literals: {},
        patterns: { item: ref('item') },
        premises,
      },
    ],
  };
}

function makeSystem(premises: Array<SystemRelationRulePremise>): System {
  return {
    description: 'A minimal system for prim_not_con validation tests',
    syntax: {
      value: {
        description: 'Values',
        suggestions: ['v'],
        grammar: [
          { id: 'zero', description: 'Zero', tex_parts: ['0'], fixity: 'none', arguments: [] },
          {
            id: 'succ',
            description: 'Successor',
            tex_parts: ['S'],
            fixity: 'prefix',
            arguments: [{ from: 'value', id: 'value', tex: 'v' }],
          },
        ],
      },
    },
    relations: { not_zero: notZeroRelation(premises) },
  };
}

function makeQuery(relation: string, args: Array<Term>): Query {
  return {
    relation,
    args,
    max_results: 1,
    variables: { item: 'v' },
    literals: {},
  };
}

function makeQueryResult(constraint: QueryResultSolutionConstraintsNotCon): QueryResult {
  return {
    count: 1,
    solutions: [{ variables: {}, constraints: { neq: [], not_con: [constraint] } }],
  };
}

function diagnosticCodes(diagnostics: Array<{ code?: string }>): Array<string | undefined> {
  return diagnostics.map(diagnostic => diagnostic.code);
}

describe('prim_not_con premise arguments', () => {
  it('validates a valid System with a prim_not_con premise', () => {
    expect(validateSystem(makeSystem([tagPremise(zero)]), FILENAME)).toEqual([]);
  });

  it('rejects a premise with one argument', () => {
    const invalid = makeSystem([notConPremise([zero])]);

    expect(diagnosticCodes(validateSystem(invalid, FILENAME))).toContain('CAC-M');
  });

  it('rejects a premise with three arguments', () => {
    const invalid = makeSystem([notConPremise([zero, ref('item'), zero])]);

    expect(diagnosticCodes(validateSystem(invalid, FILENAME))).toContain('CAC-E');
  });
});

describe('prim_not_con premise tags', () => {
  it('rejects a tag that is a ref', () => {
    const invalid = makeSystem([tagPremise(ref('item'))]);

    expect(diagnosticCodes(validateSystem(invalid, FILENAME))).toContain('CAC-T');
  });

  it('rejects a non-nullary constructor tag with arguments', () => {
    const invalid = makeSystem([tagPremise(con('value', 'succ', [zero]))]);
    const codes = diagnosticCodes(validateSystem(invalid, FILENAME));

    expect(codes).toContain('CAC-T');
    expect(codes).not.toContain('CAC-M');
  });

  it('rejects a tag with an undefined syntax category', () => {
    const invalid = makeSystem([tagPremise(con('missing', 'zero', []))]);

    expect(diagnosticCodes(validateSystem(invalid, FILENAME))).toContain('ODS-S');
  });

  it('rejects a tag with an undefined constructor', () => {
    const invalid = makeSystem([tagPremise(con('value', 'missing', []))]);

    expect(diagnosticCodes(validateSystem(invalid, FILENAME))).toContain('ODS-C');
  });

  it('rejects a tag with an invalid identifier', () => {
    const invalid = makeSystem([tagPremise(con('value', 'Bad Tag', []))]);

    expect(diagnosticCodes(validateSystem(invalid, FILENAME))).toContain('VI-I');
  });
});

describe('prim_not_con queries', () => {
  it('accepts a top-level prim_not_con query without an undefined-relation error', () => {
    const query = makeQuery('prim_not_con', [zero, ref('item')]);

    expect(validateQuery(query, makeSystem([tagPremise(zero)]), FILENAME)).toEqual([]);
  });

  it('rejects a query with one argument', () => {
    const query = makeQuery('prim_not_con', [zero]);

    expect(
      diagnosticCodes(validateQuery(query, makeSystem([tagPremise(zero)]), FILENAME)),
    ).toContain('CAC-M');
  });

  it('rejects a query with three arguments', () => {
    const query = makeQuery('prim_not_con', [zero, ref('item'), zero]);

    expect(
      diagnosticCodes(validateQuery(query, makeSystem([tagPremise(zero)]), FILENAME)),
    ).toContain('CAC-E');
  });

  it('rejects a ref tag in a query', () => {
    const query = makeQuery('prim_not_con', [ref('item'), ref('item')]);

    expect(
      diagnosticCodes(validateQuery(query, makeSystem([tagPremise(zero)]), FILENAME)),
    ).toContain('CAC-T');
  });
});

describe('reserved prim_not_con relation name', () => {
  it('rejects a System relation named prim_not_con', () => {
    const reserved = makeSystem([]);
    reserved.relations.prim_not_con = notZeroRelation([]);

    expect(diagnosticCodes(validateSystem(reserved, FILENAME))).toContain('ODR-R');
  });
});

describe('prim_not_con constraints in QueryResults', () => {
  it('accepts a valid constraint term', () => {
    const queryResult = makeQueryResult({
      from: 'value',
      tag: 'zero',
      term: { is: 'con', from: 'value', tag: 'succ', args: [] },
    });

    expect(validateQueryResult(queryResult, makeSystem([]), FILENAME)).toEqual([]);
  });

  it('reports an invalid constraint term at the term location', () => {
    const queryResult = makeQueryResult({
      from: 'value',
      tag: 'zero',
      term: { is: 'lit', id: 'Bad Id' },
    });

    const diagnostic = validateQueryResult(queryResult, makeSystem([]), FILENAME).find(
      candidate => candidate.code === 'VI-I',
    );

    expect(diagnostic?.relatedLocations.find(related => related.label === 'In')?.location).toEqual({
      is: 'path',
      path: ['query-result', 0, 'constraints', 'not_con', 0, 'term'],
    });
  });
});
