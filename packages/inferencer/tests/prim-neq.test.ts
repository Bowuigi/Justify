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

describe('prim_neq query results', () => {
  it('returns a solution for different ground constructors', () => {
    const solution = expectOneSolution(fixtureSystem, query('different', [zero, successor]));

    expect(solution).toBeDefined();
  });

  it('returns no solutions for equal ground constructors', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('different', [zero, zero])),
    );

    expect(solutions).toEqual([]);
  });

  it('returns a solution for different nested constructors', () => {
    const left = pair(zero, successor);
    const right = pair(successor, zero);

    const solution = expectOneSolution(fixtureSystem, query('different', [left, right]));

    expect(solution).toBeDefined();
  });

  it('returns no solutions for equal nested constructors', () => {
    const left = pair(zero, successor);
    const right = pair(zero, successor);

    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('different', [left, right])),
    );

    expect(solutions).toEqual([]);
  });
});

describe('prim_neq matched pair results', () => {
  it('returns a solution when a matched pair contains different values', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('differentPair', [pair(zero, successor)]),
    );

    expect(solution.variables).toEqual({});
  });

  it('returns no solutions when a matched pair contains equal values', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('differentPair', [pair(zero, zero)])),
    );

    expect(solutions).toEqual([]);
  });

  it('returns a pending solution for two unbound query variables', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('different', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(Object.keys(solution.variables)).toEqual(['left', 'right']);
  });
});

describe('prim_neq derivation', () => {
  it('records a resolved prim_neq premise', () => {
    const solution = expectOneSolution(fixtureSystem, query('different', [zero, successor]));
    const [premise] = derivationOf(solution).premises;

    expect(premise).toBeDefined();
    expect(premise?.relation).toBe('prim_neq');
    expect(premise?.rule).toBe('prim');
    expect(premise?.premises).toEqual([]);
    expect(premise?.args).toEqual([zero, successor]);
  });
});

describe('surfaced pending prim_neq constraints', () => {
  it('surfaces a pending constraint for two unbound query variables', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('different', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(solution.constraints).toMatchInlineSnapshot(`
      {
        "neq": [
          {
            "a": {
              "counter": 2,
              "id": "left",
              "is": "var",
            },
            "b": {
              "counter": 3,
              "id": "right",
              "is": "var",
            },
          },
        ],
        "not_con": [],
      }
    `);
  });
});

describe('surfaced absent prim_neq constraints', () => {
  it('returns no constraints for different ground constructors', () => {
    const solution = expectOneSolution(fixtureSystem, query('different', [zero, successor]));

    expect(solution.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('returns no constraints when earlier bindings make the terms different', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('differentAfterBindings', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(solution.constraints).toEqual({ neq: [], not_con: [] });
  });
});

describe('surfaced resolved prim_neq constraints', () => {
  it('keeps a constraint with one bound side and one unbound side', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('differentWithBoundSide', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(solution.constraints.neq).toEqual([
      {
        a: zero,
        b: { is: 'var', id: 'right', counter: 3 },
      },
    ]);
  });

  it('removes a constraint when later bindings make the terms different', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('differentBeforeBindings', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(solution.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('rejects a constraint when later bindings make the terms equal', () => {
    const solutions = expectSolutions(
      performQuery(
        fixtureSystem,
        query('differentBeforeEqualBindings', [ref('left'), ref('right')], ['left', 'right']),
      ),
    );

    expect(solutions).toEqual([]);
  });
});

describe('top-level prim_neq query', () => {
  it('returns no solutions for equal ground constructors', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, query('prim_neq', [zero, zero])));

    expect(solutions).toEqual([]);
  });

  it('returns a solution without constraints for different ground constructors', () => {
    const solution = expectOneSolution(fixtureSystem, query('prim_neq', [zero, successor]));

    expect(solution.constraints).toEqual({ neq: [], not_con: [] });
  });

  it('returns a solution with one constraint for two unbound variables', () => {
    const solution = expectOneSolution(
      fixtureSystem,
      query('prim_neq', [ref('left'), ref('right')], ['left', 'right']),
    );

    expect(solution.constraints.neq).toHaveLength(1);
  });
});
