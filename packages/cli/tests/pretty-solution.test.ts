import process from 'node:process';
import { stripVTControlCharacters } from 'node:util';

import type {
  Derivation,
  DerivationTerm,
  QueryResultSolution,
  QueryResultSolutionConstraints,
} from '@justify/core';
import { afterEach, describe, expect, it } from 'vitest';

import { prettySolution } from '../render.ts';
import { captureStream, restoreStream, setColorSupport } from './helpers.ts';

const originalStdout = captureStream(process.stdout);

function variable(id: string, counter: number): DerivationTerm {
  return { is: 'var', id, counter };
}

function literal(id: string): DerivationTerm {
  return { is: 'lit', id };
}

function constructor(from: string, tag: string, args: Array<DerivationTerm> = []): DerivationTerm {
  return { is: 'con', from, tag, args };
}

function emptyConstraints(): QueryResultSolutionConstraints {
  return { neq: [], not_con: [] };
}

function renderPretty(solutionValue: QueryResultSolution): string {
  return stripVTControlCharacters(prettySolution(solutionValue)).trimEnd();
}

afterEach(() => {
  restoreStream(process.stdout, originalStdout);
});

describe('prettySolution bindings and styling', () => {
  it('should render variable bindings including variables, literals, and multi-arg constructors', () => {
    const solution: QueryResultSolution = {
      variables: {
        x: variable('x', 0),
        l: literal('y'),
        t: constructor('type', 'arrow', [constructor('type', 'unit'), constructor('type', 'unit')]),
      },
      constraints: emptyConstraints(),
    };

    const output = renderPretty(solution);

    expect(output).toBe(
      ['Bindings', '  x = x@0', '  l = !y', '  t = arrow(unit(), unit())'].join('\n'),
    );
  });

  it('should style literal terms as yellow when stdout supports color', () => {
    setColorSupport(process.stdout, true);
    const solution: QueryResultSolution = {
      variables: { k: literal('x') },
      constraints: emptyConstraints(),
    };

    const output = prettySolution(solution);

    expect(output).toBe('Bindings\n  k = \u001B[33m!x\u001B[39m\n');
  });

  it('should hide all headings when bindings, constraints, and derivation are absent', () => {
    const solution: QueryResultSolution = {
      variables: {},
      constraints: emptyConstraints(),
    };

    expect(renderPretty(solution)).toBe('');
  });
});

describe('prettySolution constraints', () => {
  it.each([
    {
      label: 'one line per not_con constraint under a single Constraints heading',
      constraints: {
        neq: [],
        not_con: [
          { from: 'bool', tag: 'true', term: variable('a', 1) },
          { from: 'bool', tag: 'false', term: constructor('list', 'cons', [variable('b', 2)]) },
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
      constraints: { neq: [{ a: variable('a', 1), b: literal('k') }], not_con: [] },
      expected: 'Constraints\n  a@1 =/= !k',
    },
    {
      label: 'both neq and not_con lines under one Constraints heading',
      constraints: {
        neq: [{ a: variable('a', 1), b: constructor('nat', 'zero') }],
        not_con: [{ from: 'bool', tag: 'true', term: variable('b', 2) }],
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
      args: [constructor('number', 'zero'), constructor('number', 'zero')],
      premises: [],
    };
    const solution: QueryResultSolution = {
      variables: {},
      constraints: emptyConstraints(),
      derivation: {
        rule: 'pair',
        relation: 'both',
        args: [literal('n'), literal('m')],
        premises: [
          {
            rule: 'ind',
            relation: 'equal',
            args: [
              constructor('number', 'succ', [constructor('number', 'zero')]),
              constructor('number', 'succ', [constructor('number', 'zero')]),
            ],
            premises: [leaf],
          },
          { rule: 'right', relation: 'ok', args: [literal('m')], premises: [] },
        ],
      },
    };

    const output = renderPretty(solution);

    expect(output).toBe(
      [
        'Derivation',
        '[pair] both(!n, !m)',
        '│ [ind] equal(succ(zero()), succ(zero()))',
        '│ │ [base] equal(zero(), zero())',
        '│ [right] ok(!m)',
      ].join('\n'),
    );
  });
});
