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
const primNeq: Premise = { relation: 'prim_neq', args: [ref('left'), ref('right')] };

function differentRule(id: string, premises: Array<Premise>): Rule {
  return rule(id, { left: 'l', right: 'r' }, { left: ref('left'), right: ref('right') }, premises);
}

const fixtureSystem = {
  description: 'A minimal system for prim_neq premise tests',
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
    different: makeRelation(
      'Two different values',
      ['left', 'right'],
      [differentRule('diff', [primNeq])],
    ),
    differentPair: makeRelation(
      'A pair with different values',
      ['item'],
      [
        rule('diff-pair', { left: 'l', right: 'r' }, { item: pair(ref('left'), ref('right')) }, [
          primNeq,
        ]),
      ],
    ),
    zeroValue: makeRelation('A zero value', ['item'], [rule('zero', {}, { item: zero }, [])]),
    successorValue: makeRelation(
      'A successor value',
      ['item'],
      [rule('successor', {}, { item: successor }, [])],
    ),
    differentAfterBindings: makeRelation(
      'Different values after bindings',
      ['left', 'right'],
      [
        differentRule('diff-after-bindings', [
          { relation: 'zeroValue', args: [ref('left')] },
          { relation: 'successorValue', args: [ref('right')] },
          primNeq,
        ]),
      ],
    ),
    differentWithBoundSide: makeRelation(
      'Different values with one bound side',
      ['left', 'right'],
      [differentRule('diff-bound-side', [{ relation: 'zeroValue', args: [ref('left')] }, primNeq])],
    ),
    differentBeforeBindings: makeRelation(
      'Different values before bindings',
      ['left', 'right'],
      [
        differentRule('diff-before-bindings', [
          primNeq,
          { relation: 'zeroValue', args: [ref('left')] },
          { relation: 'successorValue', args: [ref('right')] },
        ]),
      ],
    ),
    differentBeforeEqualBindings: makeRelation(
      'Equal values before bindings',
      ['left', 'right'],
      [
        differentRule('diff-before-equal-bindings', [
          primNeq,
          { relation: 'zeroValue', args: [ref('left')] },
          { relation: 'zeroValue', args: [ref('right')] },
        ]),
      ],
    ),
  },
} satisfies System;

describe('prim_neq ground and pair matching', () => {
  it('should succeed without constraints for different ground constructors', () => {
    const solution = expectOneSolution(fixtureSystem, query('different', [zero, successor]));

    expect(solution.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('should fail for equal ground constructors', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('different', [zero, zero])),
    );

    expect(solutions).toEqual([]);
  });

  it('should succeed for different nested constructors and fail when equal', () => {
    const differentSolutions = expectSolutions(
      performQuery(
        fixtureSystem,
        query('different', [pair(zero, successor), pair(successor, zero)]),
      ),
    );
    const equalSolutions = expectSolutions(
      performQuery(
        fixtureSystem,
        query('different', [pair(zero, successor), pair(zero, successor)]),
      ),
    );

    expect(differentSolutions).toHaveLength(1);
    expect(equalSolutions).toEqual([]);
  });

  it('should check inequality on matched pair components', () => {
    const valid = expectOneSolution(fixtureSystem, query('differentPair', [pair(zero, successor)]));
    const invalid = expectSolutions(
      performQuery(fixtureSystem, query('differentPair', [pair(zero, zero)])),
    );

    expect(valid.variables).toEqual({});
    expect(invalid).toEqual([]);
  });
});

describe('prim_neq derivation and pending constraints', () => {
  it('should record a resolved prim_neq derivation leaf', () => {
    const solution = expectOneSolution(fixtureSystem, query('different', [zero, successor]));
    const [premise] = derivationOf(solution).premises;

    expect(premise).toEqual({
      relation: 'prim_neq',
      rule: 'prim',
      premises: [],
      args: [zero, successor],
    });
  });

  it('should surface a pending constraint for two unbound query variables', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('different', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(solution.constraints).toEqual({
      neq: [
        {
          a: { is: 'var', id: 'left', counter: 2 },
          b: { is: 'var', id: 'right', counter: 3 },
        },
      ],
      not_con: [],
    });
  });
});

describe('prim_neq constraint resolution', () => {
  it('should keep a constraint when only one side is bound', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('differentWithBoundSide', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(solution.constraints.neq).toEqual([
      { a: zero, b: { is: 'var', id: 'right', counter: 3 } },
    ]);
  });

  it('should clear a constraint when earlier or later bindings differ', () => {
    const after = expectOneSolution(
      fixtureSystem,
      query('differentAfterBindings', [ref('left'), ref('right')], ['left', 'right']),
    );
    const before = expectOneSolution(
      fixtureSystem,
      query('differentBeforeBindings', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(after.constraints).toEqual({ neq: [], not_con: [] });
    expect(before.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('should reject a constraint when later bindings make the terms equal', () => {
    const solutions = expectSolutions(
      performQuery(
        fixtureSystem,
        query('differentBeforeEqualBindings', [ref('left'), ref('right')], ['left', 'right']),
      ),
    );

    expect(solutions).toEqual([]);
  });
});

describe('prim_neq top-level query', () => {
  it('should fail for equal ground constructors', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, query('prim_neq', [zero, zero])));

    expect(solutions).toEqual([]);
  });

  it('should succeed without constraints for different ground constructors', () => {
    const solution = expectOneSolution(fixtureSystem, query('prim_neq', [zero, successor]));

    expect(solution.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('should surface one pending constraint for two unbound variables', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_neq', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(solution.constraints.neq).toHaveLength(1);
  });
});
