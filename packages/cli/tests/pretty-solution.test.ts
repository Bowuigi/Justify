import process from 'node:process';
import { stripVTControlCharacters } from 'node:util';

import type { Derivation, QueryResultSolution } from '@justify/core';
import { drvCon, drvLit, drvVar, emptyConstraints } from '@justify/test-utils/builders.ts';
import { describe, expect, it } from 'vitest';

import { prettySolution } from '../render.ts';
import { setColorSupport } from './helpers.ts';

function renderPretty(solutionValue: QueryResultSolution): string {
  return stripVTControlCharacters(prettySolution(solutionValue)).trimEnd();
}

describe('prettySolution bindings', () => {
  it('should render variable bindings including variables, literals, and multi-arg constructors', () => {
    const solution: QueryResultSolution = {
      variables: {
        x: drvVar('x', 0),
        l: drvLit('y'),
        t: drvCon('arrow', [drvCon('unit', [], 'type'), drvCon('unit', [], 'type')], 'type'),
      },
      constraints: emptyConstraints(),
    };

    const output = renderPretty(solution);

    expect(output).toMatchInlineSnapshot(`
      "Bindings
        x = x@0
        l = !y
        t = arrow(unit(), unit())"
    `);
  });

  it('should hide all headings when bindings, constraints, and derivation are absent', () => {
    const solution: QueryResultSolution = {
      variables: {},
      constraints: emptyConstraints(),
    };

    expect(renderPretty(solution)).toBe('');
  });
});

describe('prettySolution styling', () => {
  it('should style literal terms as yellow when stdout supports color', () => {
    setColorSupport(process.stdout, true);
    const solution: QueryResultSolution = {
      variables: { k: drvLit('x') },
      constraints: emptyConstraints(),
    };

    const output = prettySolution(solution);

    expect(output).toBe('Bindings\n  k = \u001B[33m!x\u001B[39m\n');
  });

  it('should style variable, constructor, separator, rule, relation, and derivation tokens when stdout supports color', () => {
    setColorSupport(process.stdout, true);
    const solution: QueryResultSolution = {
      variables: {
        t: drvCon('pair', [drvVar('a', 1), drvLit('b')], 'prod'),
      },
      constraints: emptyConstraints(),
      derivation: {
        rule: 'outer',
        relation: 'rel',
        args: [drvVar('a', 1)],
        premises: [
          {
            rule: 'inner',
            relation: 'sub',
            args: [drvLit('b')],
            premises: [],
          },
        ],
      },
    };

    const output = prettySolution(solution);

    expect(output).toBe(
      [
        'Bindings',
        '  t = \u001B[34mpair\u001B[39m(\u001B[35ma@1\u001B[39m\u001B[1m, \u001B[22m\u001B[33m!b\u001B[39m)',
        'Derivation',
        '[\u001B[32mouter\u001B[39m] \u001B[36mrel\u001B[39m(\u001B[35ma@1\u001B[39m)',
        '\u001B[90m│ \u001B[39m[\u001B[32minner\u001B[39m] \u001B[36msub\u001B[39m(\u001B[33m!b\u001B[39m)',
        '',
      ].join('\n'),
    );
  });
});

describe('prettySolution constraints', () => {
  it.for([
    {
      label: 'one line per not_con constraint under a single Constraints heading',
      constraints: {
        neq: [],
        not_con: [
          { from: 'bool', tag: 'true', term: drvVar('a', 1) },
          { from: 'bool', tag: 'false', term: drvCon('cons', [drvVar('b', 2)], 'list') },
        ],
      },
      expected: [
        'Constraints',
        '  a@1 is not the constructor bool/true',
        '  cons(b@2) is not the constructor bool/false',
      ].join('\n'),
    },
    {
      label: 'the Constraints heading when only neq constraints exist',
      constraints: { neq: [{ a: drvVar('a', 1), b: drvLit('k') }], not_con: [] },
      expected: 'Constraints\n  a@1 =/= !k',
    },
    {
      label: 'both neq and not_con lines under one Constraints heading',
      constraints: {
        neq: [{ a: drvVar('a', 1), b: drvCon('zero', [], 'nat') }],
        not_con: [{ from: 'bool', tag: 'true', term: drvVar('b', 2) }],
      },
      expected: 'Constraints\n  a@1 =/= zero()\n  b@2 is not the constructor bool/true',
    },
  ])('should show $label', ({ constraints, expected }) => {
    const solution: QueryResultSolution = { variables: {}, constraints };

    const output = renderPretty(solution);

    expect(output).toBe(expected);
  });
});

describe('prettySolution derivations', () => {
  it('should render nested derivation trees and sibling premises with vertical bar indentation', () => {
    const leaf: Derivation = {
      rule: 'base',
      relation: 'equal',
      args: [drvCon('zero', [], 'number'), drvCon('zero', [], 'number')],
      premises: [],
    };
    const solution: QueryResultSolution = {
      variables: {},
      constraints: emptyConstraints(),
      derivation: {
        rule: 'pair',
        relation: 'both',
        args: [drvLit('n'), drvLit('m')],
        premises: [
          {
            rule: 'ind',
            relation: 'equal',
            args: [
              drvCon('succ', [drvCon('zero', [], 'number')], 'number'),
              drvCon('succ', [drvCon('zero', [], 'number')], 'number'),
            ],
            premises: [leaf],
          },
          { rule: 'right', relation: 'ok', args: [drvLit('m')], premises: [] },
        ],
      },
    };

    const output = renderPretty(solution);

    expect(output).toMatchInlineSnapshot(`
      "Derivation
      [pair] both(!n, !m)
      │ [ind] equal(succ(zero()), succ(zero()))
      │ │ [base] equal(zero(), zero())
      │ [right] ok(!m)"
    `);
  });
});
