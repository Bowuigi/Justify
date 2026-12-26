import type { System } from '@justify/core';
import { describe, expect, it } from 'vitest';

import { performQuery } from '../lib.ts';
import {
  coreCon,
  derivationOf,
  expectOneSolution,
  expectSolutions,
  makeRelation,
  pair,
  type Premise,
  query,
  ref,
  rule,
  type Rule,
} from './helpers.ts';

const zero = coreCon('value', 'zero', []);
const successor = coreCon('value', 'succ', [zero]);

const notSuccPremise: Premise = {
  relation: 'prim_not_con',
  args: [coreCon('value', 'succ', []), ref('item')],
};
const pairNotSuccPremise: Premise = {
  relation: 'prim_not_con',
  args: [coreCon('value', 'succ', []), ref('left')],
};
const pairTermPremise: Premise = {
  relation: 'prim_not_con',
  args: [coreCon('value', 'succ', []), coreCon('value', 'pair', [ref('left'), ref('right')])],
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
    { item: coreCon('value', 'pair', [ref('left'), ref('right')]) },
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

describe('prim_not_con premise bindings', () => {
  it('should succeed without constraints for a different ground constructor', () => {
    const solution = expectOneSolution(fixtureSystem, query('isNotSucc', [zero]));

    expect(solution.constraints.not_con).toEqual([]);
  });

  it('should fail for the forbidden ground constructor', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, query('isNotSucc', [successor])));

    expect(solutions).toEqual([]);
  });

  it('should succeed when the binding differs regardless of premise order', () => {
    const before = expectOneSolution(
      fixtureSystem,
      query('notSuccBeforeBinding', [ref('item')], ['item']),
    );
    const after = expectOneSolution(
      fixtureSystem,
      query('notSuccAfterBinding', [ref('item')], ['item']),
    );

    expect(before.constraints.not_con).toEqual([]);
    expect(before.variables).toEqual({ item: zero });
    expect(after.constraints.not_con).toEqual([]);
    expect(after.variables).toEqual({ item: zero });
  });

  it('should fail when the forbidden binding runs before or after the constraint', () => {
    const afterBinding = expectSolutions(
      performQuery(fixtureSystem, query('notSuccConflict', [ref('item')], ['item'])),
    );
    const beforeBinding = expectSolutions(
      performQuery(fixtureSystem, query('notSuccConflictBefore', [ref('item')], ['item'])),
    );

    expect(afterBinding).toEqual([]);
    expect(beforeBinding).toEqual([]);
  });
});

describe('prim_not_con premise constraints and derivation', () => {
  it('should surface a pending constraint for an unbound query variable', () => {
    const solution = expectOneSolution(fixtureSystem, query('isNotSucc', [ref('item')], ['item']));

    expect(solution.constraints.not_con).toEqual([
      { from: 'value', tag: 'succ', term: { is: 'var', id: 'item', counter: 1 } },
    ]);
  });

  it('should prune a nested constraint when the outer constructor already differs', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('pairNotSuccResolved', [pair(ref('left'), ref('right'))], ['left', 'right']),
    );

    expect(solution.constraints.not_con).toEqual([]);
  });

  it('should record a resolved prim_not_con derivation leaf', () => {
    const solution = expectOneSolution(fixtureSystem, query('isNotSucc', [zero]));
    const [premise] = derivationOf(solution).premises;

    expect(premise).toEqual({
      relation: 'prim_not_con',
      rule: 'prim',
      premises: [],
      args: [coreCon('value', 'succ', []), zero],
    });
  });

  it('should enforce prim_not_con on nested pair fields', () => {
    const rejected = expectSolutions(
      performQuery(fixtureSystem, query('pairNotSuccLeft', [pair(successor, zero)])),
    );
    const accepted = expectOneSolution(
      fixtureSystem,
      query('pairNotSuccLeft', [pair(zero, successor)]),
    );
    const pending = expectOneSolution(
      fixtureSystem,
      query('pairNotSuccLeft', [pair(ref('left'), ref('right'))], ['left', 'right']),
    );

    expect(rejected).toEqual([]);
    expect(accepted.constraints.not_con).toEqual([]);
    expect(pending.constraints.not_con).toEqual([
      { from: 'value', tag: 'succ', term: { is: 'var', id: 'left', counter: 2 } },
    ]);
  });
});

describe('prim_not_con top-level query', () => {
  it('should fail for the forbidden constructor and succeed for a different one', () => {
    const rejected = expectSolutions(
      performQuery(fixtureSystem, query('prim_not_con', [coreCon('value', 'succ', []), successor])),
    );
    const accepted = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [coreCon('value', 'succ', []), zero]),
    );

    expect(rejected).toEqual([]);
    expect(accepted.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('should succeed when the forbidden tag comes from a different syntax category', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [coreCon('other', 'succ', []), successor]),
    );

    expect(solution.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('should surface one pending constraint for an unbound variable', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [coreCon('value', 'succ', []), ref('item')], ['item']),
    );

    expect(solution.constraints.not_con).toEqual([
      { from: 'value', tag: 'succ', term: { is: 'var', id: 'item', counter: 0 } },
    ]);
  });
});

describe('prim_not_con top-level derivation and errors', () => {
  it('should record a prim_not_con derivation leaf', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [coreCon('value', 'succ', []), zero]),
    );
    const derivation = derivationOf(solution);

    expect(derivation).toEqual({
      relation: 'prim_not_con',
      rule: 'prim',
      premises: [],
      args: [coreCon('value', 'succ', []), zero],
    });
  });

  it('should report a fatal error when the first argument is not a constructor', () => {
    const result = performQuery(
      fixtureSystem,
      query('prim_not_con', [ref('item'), zero], ['item']),
    );

    expect(typeof result).toBe('string');
    if (typeof result !== 'string') {
      throw new TypeError('Expected a fatal error string.');
    }
    expect(result).toContain('Should have been caught by the validator');
  });
});
