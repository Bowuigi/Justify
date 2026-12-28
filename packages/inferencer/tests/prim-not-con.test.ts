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
  successorValue as successor,
  valueSystem,
  zeroValue as zero,
} from './helpers.ts';

const notSuccPremise: Premise = {
  relation: 'prim_not_con',
  args: [coreCon('value', 'succ', [zero]), ref('item')],
};
const isZeroPremise: Premise = { relation: 'isZero', args: [ref('item')] };
const isSuccessorPremise: Premise = { relation: 'isSuccessor', args: [ref('item')] };

function notSuccRule(id: string, premises: Array<Premise>): Rule {
  return rule(id, { item: 'i' }, { item: ref('item') }, premises);
}

function pairRule(id: string, premises: Array<Premise>): Rule {
  return rule(id, { left: 'l', right: 'r' }, { item: pair(ref('left'), ref('right')) }, premises);
}

const fixtureSystem = valueSystem('A minimal system for prim_not_con premise tests', {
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
    [
      pairRule('pair-not-succ-left', [
        { relation: 'prim_not_con', args: [coreCon('value', 'succ', [zero]), ref('left')] },
      ]),
    ],
  ),
  pairNotSuccResolved: makeRelation(
    'A pair with a resolved left',
    ['item'],
    [
      pairRule('pair-not-succ-resolved', [
        {
          relation: 'prim_not_con',
          args: [coreCon('value', 'succ', [zero]), pair(ref('left'), ref('right'))],
        },
        { relation: 'leftIsZero', args: [ref('left')] },
      ]),
    ],
  ),
});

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

    expect(solution.constraints.not_con).toHaveLength(1);
    const [constraint] = solution.constraints.not_con;
    expect(constraint).toMatchObject({ from: 'value', tag: 'succ' });
    expect.assert(constraint?.term.is === 'var');
    expect(constraint.term.id).toBe('item');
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
      args: [coreCon('value', 'succ', [zero]), zero],
    });
  });

  it('should reject a pair whose forbidden left field matches', () => {
    const rejected = expectSolutions(
      performQuery(fixtureSystem, query('pairNotSuccLeft', [pair(successor, zero)])),
    );

    expect(rejected).toEqual([]);
  });

  it('should accept a pair whose left field is not the forbidden constructor', () => {
    const accepted = expectOneSolution(
      fixtureSystem,
      query('pairNotSuccLeft', [pair(zero, successor)]),
    );

    expect(accepted.constraints.not_con).toEqual([]);
  });

  it('should surface a pending constraint for an unbound nested pair field', () => {
    const pending = expectOneSolution(
      fixtureSystem,
      query('pairNotSuccLeft', [pair(ref('left'), ref('right'))], ['left', 'right']),
    );

    expect(pending.constraints.not_con).toHaveLength(1);
    const [constraint] = pending.constraints.not_con;
    expect(constraint).toMatchObject({ from: 'value', tag: 'succ' });
    expect.assert(constraint?.term.is === 'var');
    expect(constraint.term.id).toBe('left');
  });
});

describe('prim_not_con top-level query', () => {
  it('should fail for the forbidden constructor', () => {
    const rejected = expectSolutions(
      performQuery(
        fixtureSystem,
        query('prim_not_con', [coreCon('value', 'succ', [zero]), successor]),
      ),
    );

    expect(rejected).toEqual([]);
  });

  it('should succeed for a different constructor', () => {
    const accepted = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [coreCon('value', 'succ', [zero]), zero]),
    );

    expect(accepted.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('should succeed when the forbidden tag comes from a different syntax category', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [coreCon('other', 'succ', [zero]), successor]),
    );

    expect(solution.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('should surface one pending constraint for an unbound variable', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [coreCon('value', 'succ', [zero]), ref('item')], ['item']),
    );

    expect(solution.constraints.not_con).toHaveLength(1);
    const [constraint] = solution.constraints.not_con;
    expect(constraint).toMatchObject({ from: 'value', tag: 'succ' });
    expect.assert(constraint?.term.is === 'var');
    expect(constraint.term.id).toBe('item');
  });
});

describe('prim_not_con top-level derivation and errors', () => {
  it('should record a prim_not_con derivation leaf', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_not_con', [coreCon('value', 'succ', [zero]), zero]),
    );
    const derivation = derivationOf(solution);

    expect(derivation).toEqual({
      relation: 'prim_not_con',
      rule: 'prim',
      premises: [],
      args: [coreCon('value', 'succ', [zero]), zero],
    });
  });

  it('should report a fatal error when the first argument is not a constructor', () => {
    const result = performQuery(
      fixtureSystem,
      query('prim_not_con', [ref('item'), zero], ['item']),
    );

    expect(result).toFailWithFatalError('Should have been caught by the validator');
  });
});
