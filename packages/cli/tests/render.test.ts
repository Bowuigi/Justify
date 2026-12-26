import { stripVTControlCharacters } from 'node:util';

import type {
  DerivationTerm,
  QueryResultSolution,
  QueryResultSolutionConstraints,
} from '@justify/core';
import { describe, expect, it } from 'vitest';

import { prettySolution } from '../render.ts';

function variable(id: string, counter: number): DerivationTerm {
  return { is: 'var', id, counter };
}

function constructor(from: string, tag: string, args: Array<DerivationTerm> = []): DerivationTerm {
  return { is: 'con', from, tag, args };
}

function solution(constraints: QueryResultSolutionConstraints): QueryResultSolution {
  return { variables: {}, constraints };
}

function render(solutionValue: QueryResultSolution): string {
  return stripVTControlCharacters(prettySolution(solutionValue)).trimEnd();
}

describe('prettySolution not_con constraints', () => {
  it('shows one line per not_con constraint under a single Constraints heading', () => {
    const output = render(
      solution({
        neq: [],
        not_con: [
          { from: 'bool', tag: 'true', term: variable('a', 1) },
          { from: 'bool', tag: 'false', term: constructor('list', 'cons', [variable('b', 2)]) },
        ],
      }),
    );

    expect(output).toBe(
      [
        'Constraints',
        '  a@1 is not the constructor bool/true',
        '  cons(b@2) is not the constructor bool/false',
      ].join('\n'),
    );
  });

  it('shows both neq and not_con lines under one Constraints heading', () => {
    const output = render(
      solution({
        neq: [{ a: variable('a', 1), b: constructor('nat', 'zero') }],
        not_con: [{ from: 'bool', tag: 'true', term: variable('b', 2) }],
      }),
    );

    expect(output).toBe(
      ['Constraints', '  a@1 =/= zero()', '  b@2 is not the constructor bool/true'].join('\n'),
    );
    expect(output.match(/^Constraints$/gmu)).toHaveLength(1);
  });

  it('hides the Constraints heading when both constraint lists are empty', () => {
    expect(render(solution({ neq: [], not_con: [] }))).toBe('');
  });
});
