// oxlint-disable max-lines
import type { Derivation, Query, QueryResultSolution, System, Term, TermCon } from '@justify/core';
import { describe, expect, it } from 'vitest';

import { performQuery } from '../lib.ts';

function ref(to: string): Term {
  return { is: 'ref', to };
}

function con(from: string, tag: string, args: Array<Term>): TermCon {
  return { is: 'con', from, tag, args };
}

function query(relation: string, args: Array<Term>, variables: Array<string> = []): Query {
  return {
    relation,
    max_results: 1,
    variables: Object.fromEntries(variables.map(variable => [variable, variable])),
    literals: {},
    args,
  };
}

const zero = con('value', 'zero', []);
const successor = con('value', 'succ', [zero]);

function pair(left: Term, right: Term): TermCon {
  return con('value', 'pair', [left, right]);
}

type Relation = System['relations'][string];
type Rule = Relation['rules'][number];
type Premise = Rule['premises'][number];

function makeRelation(
  description: string,
  argumentIds: Array<string>,
  rules: Array<Rule>,
): Relation {
  return {
    description,
    tex_parts: [],
    fixity: 'none',
    arguments: argumentIds.map(id => ({ from: 'value', id, tex: id })),
    rules,
  };
}

function rule(
  id: string,
  variables: Record<string, string>,
  patterns: Record<string, Term>,
  premises: Array<Premise>,
): Rule {
  return {
    rule: { id, tex: id },
    variables,
    literals: {},
    patterns,
    premises,
  };
}

const notSuccPremise: Premise = {
  relation: 'prim_not_con',
  args: [con('value', 'succ', []), ref('item')],
};
const pairNotSuccPremise: Premise = {
  relation: 'prim_not_con',
  args: [con('value', 'succ', []), ref('left')],
};
const pairTermPremise: Premise = {
  relation: 'prim_not_con',
  args: [con('value', 'succ', []), con('value', 'pair', [ref('left'), ref('right')])],
};
const isZeroPremise: Premise = { relation: 'isZero', args: [ref('item')] };
const isSuccessorPremise: Premise = { relation: 'isSuccessor', args: [ref('item')] };
const leftIsZeroPremise: Premise = { relation: 'leftIsZero', args: [ref('left')] };

function notSuccRule(id: string, premises: Array<Premise>): Rule {
  return rule(id, { item: 'i' }, { item: ref('item') }, premises);
}

function pairRule(id: string, premises: Array<Premise>): Rule {
  return rule(
    id,
    { left: 'l', right: 'r' },
    { item: con('value', 'pair', [ref('left'), ref('right')]) },
    premises,
  );
}

const fixtureSystem = {
  description: 'A minimal system for prim_not_con premise tests',
  syntax: {
    value: {
      description: 'Values',
      suggestions: ['v'],
      grammar: [
        {
          id: 'zero',
          description: 'The zero value',
          tex_parts: ['0'],
          fixity: 'none',
          arguments: [],
        },
        {
          id: 'succ',
          description: 'The successor of a value',
          tex_parts: ['S'],
          fixity: 'prefix',
          arguments: [{ from: 'value', id: 'value', tex: 'v' }],
        },
        {
          id: 'pair',
          description: 'A pair of values',
          tex_parts: ['(', ',', ')'],
          fixity: 'infix',
          arguments: [
            { from: 'value', id: 'left', tex: 'l' },
            { from: 'value', id: 'right', tex: 'r' },
          ],
        },
      ],
    },
  },
  relations: {
    isZero: makeRelation('A zero value', ['item'], [rule('zero', {}, { item: zero }, [])]),
    isSuccessor: makeRelation(
      'A successor value',
      ['item'],
      [rule('successor', {}, { item: successor }, [])],
    ),
    leftIsZero: makeRelation(
      'The left is zero',
      ['left'],
      [rule('zero-left', {}, { left: zero }, [])],
    ),
    isNotSucc: makeRelation(
      'A value that is not a successor',
      ['item'],
      [notSuccRule('not-succ', [notSuccPremise])],
    ),
    notSuccBeforeBinding: makeRelation(
      'Not a successor before the binding',
      ['item'],
      [notSuccRule('not-succ-before', [notSuccPremise, isZeroPremise])],
    ),
    notSuccAfterBinding: makeRelation(
      'Not a successor after the binding',
      ['item'],
      [notSuccRule('not-succ-after', [isZeroPremise, notSuccPremise])],
    ),
    notSuccConflict: makeRelation(
      'A successor is rejected',
      ['item'],
      [notSuccRule('not-succ-conflict', [isSuccessorPremise, notSuccPremise])],
    ),
    notSuccConflictBefore: makeRelation(
      'A successor is rejected when the constraint precedes the binding',
      ['item'],
      [notSuccRule('not-succ-conflict-before', [notSuccPremise, isSuccessorPremise])],
    ),
    pairNotSuccLeft: makeRelation(
      'A pair whose left is not a successor',
      ['item'],
      [pairRule('pair-not-succ-left', [pairNotSuccPremise])],
    ),
    pairNotSuccResolved: makeRelation(
      'A pair with a resolved left',
      ['item'],
      [pairRule('pair-not-succ-resolved', [pairTermPremise, leftIsZeroPremise])],
    ),
  },
} satisfies System;

function expectSolutions(result: Array<QueryResultSolution> | string): Array<QueryResultSolution> {
  expect(typeof result).not.toBe('string');
  if (typeof result === 'string') {
    throw new TypeError(`Expected query solutions, but execution failed: ${result}`);
  }
  return result;
}

function expectOneSolution(system: System, querySpec: Query): QueryResultSolution {
  const solutions = expectSolutions(performQuery(system, querySpec));
  expect(solutions).toHaveLength(1);
  return solutions[0]!;
}

function derivationOf(solution: QueryResultSolution): Derivation {
  if (solution.derivation === undefined) {
    throw new Error('Expected a derivation.');
  }
  return solution.derivation;
}

describe('prim_not_con ground results', () => {
  it('returns a solution for a different ground constructor', () => {
    const solution = expectOneSolution(fixtureSystem, query('isNotSucc', [zero]));

    expect(solution.constraints.not_con).toEqual([]);
  });

  it('returns no solutions for the forbidden ground constructor', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, query('isNotSucc', [successor])));

    expect(solutions).toEqual([]);
  });
});

describe('prim_not_con binding results', () => {
  it('returns a solution when the constraint precedes a different binding', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('notSuccBeforeBinding', [ref('item')], ['item']),
    );

    expect(solution.constraints.not_con).toEqual([]);
    expect(solution.variables).toEqual({ item: zero });
  });

  it('returns a solution when the constraint follows a different binding', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('notSuccAfterBinding', [ref('item')], ['item']),
    );

    expect(solution.constraints.not_con).toEqual([]);
    expect(solution.variables).toEqual({ item: zero });
  });

  it('returns no solutions when the forbidden binding precedes the constraint', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('notSuccConflict', [ref('item')], ['item'])),
    );

    expect(solutions).toEqual([]);
  });

  it('returns no solutions when the constraint follows the forbidden binding', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('notSuccConflict', [successor])),
    );

    expect(solutions).toEqual([]);
  });

  it('returns no solutions when the constraint precedes the forbidden binding', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('notSuccConflictBefore', [ref('item')], ['item'])),
    );

    expect(solutions).toEqual([]);
  });
});

describe('prim_not_con pending results', () => {
  it('leaves a pending constraint for an unbound query variable', () => {
    const solution = expectOneSolution(fixtureSystem, query('isNotSucc', [ref('item')], ['item']));

    expect(solution.constraints.not_con).toEqual([
      { from: 'value', tag: 'succ', term: { is: 'var', id: 'item', counter: 1 } },
    ]);
  });

  it('keeps a nested constraint with a partially resolved term', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('pairNotSuccResolved', [pair(ref('left'), ref('right'))], ['left', 'right']),
    );

    expect(solution.constraints.not_con).toEqual([
      {
        from: 'value',
        tag: 'succ',
        term: {
          is: 'con',
          from: 'value',
          tag: 'pair',
          args: [zero, { is: 'var', id: 'right', counter: 3 }],
        },
      },
    ]);
  });
});

describe('prim_not_con derivation', () => {
  it('records a resolved prim_not_con premise', () => {
    const solution = expectOneSolution(fixtureSystem, query('isNotSucc', [zero]));
    const [premise] = derivationOf(solution).premises;

    expect(premise).toBeDefined();
    expect(premise?.relation).toBe('prim_not_con');
    expect(premise?.rule).toBe('prim');
    expect(premise?.premises).toEqual([]);
    expect(premise?.args).toEqual([con('value', 'succ', []), zero]);
  });
});

describe('nested prim_not_con', () => {
  it('fails when the nested constructor is the forbidden one', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('pairNotSuccLeft', [pair(successor, zero)])),
    );

    expect(solutions).toEqual([]);
  });

  it('succeeds when the nested constructor is different', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('pairNotSuccLeft', [pair(zero, successor)]),
    );

    expect(solution.constraints.not_con).toEqual([]);
  });

  it('leaves a pending nested constraint for unbound variables', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('pairNotSuccLeft', [pair(ref('left'), ref('right'))], ['left', 'right']),
    );

    expect(solution.constraints.not_con).toEqual([
      {
        from: 'value',
        tag: 'succ',
        term: { is: 'var', id: 'left', counter: 2 },
      },
    ]);
  });
});

describe('top-level prim_not_con query', () => {
  it('returns no solutions for the forbidden constructor', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('prim_not_con', [con('value', 'succ', []), successor])),
    );

    expect(solutions).toEqual([]);
  });

  it('returns a solution without constraints for different ground constructors', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [con('value', 'succ', []), zero]),
    );

    expect(solution.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('returns a solution with one constraint for an unbound variable', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [con('value', 'succ', []), ref('item')], ['item']),
    );

    expect(solution.constraints.not_con).toHaveLength(1);
    expect(solution.constraints.not_con[0]!.from).toBe('value');
    expect(solution.constraints.not_con[0]!.tag).toBe('succ');
  });

  it('records a prim_not_con derivation leaf', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [con('value', 'succ', []), zero]),
    );
    const derivation = derivationOf(solution);

    expect(derivation.relation).toBe('prim_not_con');
    expect(derivation.rule).toBe('prim');
    expect(derivation.premises).toEqual([]);
    expect(derivation.args).toEqual([con('value', 'succ', []), zero]);
  });
});
