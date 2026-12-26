import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import { conjN, eq, run, toIdempotent, walkLog, wrapLogs, type RuleLog, type Term } from '../mk.ts';
import { con, lit, litArb, substitution, var_, type VariableTerm } from './helpers.ts';

fc.configureGlobal({ seed: 2026 });

type Solution = ReturnType<typeof run>[number];

function onlySolution(solutions: Array<Solution>): Solution {
  const [solution] = solutions;
  if (solution === undefined) {
    throw new Error('Expected one solution.');
  }
  return solution;
}

function buildAcyclicChain(targets: Array<Term | null>): ReturnType<typeof substitution> {
  const entries: Array<[VariableTerm, Term]> = [];
  for (const [index, target] of targets.entries()) {
    const key = var_(`v${index}`, index);
    if (target !== null) {
      entries.push([key, target]);
    } else if (index + 1 < targets.length) {
      entries.push([key, con('term', 'succ', [var_(`v${index + 1}`, index + 1)])]);
    }
  }
  return substitution(entries);
}

describe('wrapLogs metadata', () => {
  it('should record nested rules and keep premise arguments and order', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const z = var_('z', 2);
    const first = wrapLogs('first-rule', 'first-relation', [x], eq(x, lit('first-value')));
    const second = wrapLogs('second-rule', 'second-relation', [y], eq(y, lit('second-value')));
    const outer = wrapLogs(
      'outer-rule',
      'outer-relation',
      [z],
      conjN(eq(z, lit('outer-value')), first, second),
    );

    const solution = onlySolution(run(1, outer));

    expect(solution.log).toEqual([
      {
        rule: 'outer-rule',
        relation: 'outer-relation',
        args: [z],
        premises: [
          { rule: 'first-rule', relation: 'first-relation', args: [x], premises: [] },
          { rule: 'second-rule', relation: 'second-relation', args: [y], premises: [] },
        ],
      },
    ]);
  });

  it('should store arguments that resolve against the final substitution', () => {
    const x = var_('x', 0);
    const wrapped = wrapLogs('rule', 'relation', [x], eq(x, lit('resolved-value')));

    const solution = onlySolution(run(1, wrapped));
    const [log] = solution.log;
    if (log === undefined) {
      throw new Error('Expected one rule log.');
    }
    const resolved = walkLog(log, solution.subst);

    expect(resolved.args).toEqual([lit('resolved-value')]);
  });
});

describe('wrapLogs isolation', () => {
  it('should isolate child premises without duplicating parent logs', () => {
    const parent = wrapLogs('parent-rule', 'parent-relation', [], eq(lit('parent'), lit('parent')));
    const nested = wrapLogs('nested-rule', 'nested-relation', [], eq(lit('nested'), lit('nested')));
    const child = wrapLogs('child-rule', 'child-relation', [], nested);

    const solution = onlySolution(run(1, conjN(parent, child)));

    expect(solution.log).toEqual([
      { rule: 'parent-rule', relation: 'parent-relation', args: [], premises: [] },
      {
        rule: 'child-rule',
        relation: 'child-relation',
        args: [],
        premises: [{ rule: 'nested-rule', relation: 'nested-relation', args: [], premises: [] }],
      },
    ]);
  });
});

describe('walkLog', () => {
  it('should resolve constructors, literals, variables, and nested premises', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const z = var_('z', 2);
    const log: RuleLog = {
      rule: 'root-rule',
      relation: 'root-relation',
      args: [lit('literal-value'), x, con('term', 'pair', [y, lit('nested-literal')])],
      premises: [
        {
          rule: 'premise-rule',
          relation: 'premise-relation',
          args: [z, con('term', 'unit', [])],
          premises: [],
        },
      ],
    };
    const subst = substitution([
      [x, lit('x-value')],
      [y, con('term', 'unit', [])],
      [z, lit('z-value')],
    ]);

    const resolved = walkLog(log, subst);

    expect(resolved).toEqual({
      rule: 'root-rule',
      relation: 'root-relation',
      args: [
        lit('literal-value'),
        lit('x-value'),
        con('term', 'pair', [con('term', 'unit', []), lit('nested-literal')]),
      ],
      premises: [
        {
          rule: 'premise-rule',
          relation: 'premise-relation',
          args: [lit('z-value'), con('term', 'unit', [])],
          premises: [],
        },
      ],
    });
  });
});

describe('toIdempotent direct and chained bindings', () => {
  it('should resolve a direct binding', () => {
    const x = var_('x', 0);
    const subst = substitution([[x, lit('value')]]);

    const result = toIdempotent(subst);

    expect(result.data).toEqual([{ key: x, value: lit('value') }]);
  });

  it('should resolve a binding nested in a constructor', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const subst = substitution([
      [x, con('term', 'pair', [y])],
      [y, lit('nested-value')],
    ]);

    const result = toIdempotent(subst);

    expect(result.data).toEqual([
      { key: x, value: con('term', 'pair', [lit('nested-value')]) },
      { key: y, value: lit('nested-value') },
    ]);
  });

  it('should resolve a chain of bindings', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const z = var_('z', 2);
    const subst = substitution([
      [x, y],
      [y, z],
      [z, lit('chained-value')],
    ]);

    const result = toIdempotent(subst);

    expect(result.data).toEqual([
      { key: x, value: lit('chained-value') },
      { key: y, value: lit('chained-value') },
      { key: z, value: lit('chained-value') },
    ]);
  });
});

describe('toIdempotent properties', () => {
  it.prop([
    fc.array(fc.oneof(litArb, fc.constant<Term | null>(null)), { minLength: 1, maxLength: 5 }),
  ])('should not change when applied a second time to an acyclic chain', targets => {
    const subst = buildAcyclicChain(targets);

    const once = toIdempotent(subst);
    const twice = toIdempotent(once);

    expect(twice.data).toEqual(once.data);
  });
});
