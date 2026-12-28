import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import {
  conjN,
  delay,
  disjN,
  eq,
  run,
  toIdempotent,
  walkLog,
  wrapLogs,
  type RuleLog,
  type Term,
} from '../mk.ts';
import {
  con,
  lit,
  litArb,
  resolveTerm,
  substitution,
  var_,
  type Solution,
  type VariableTerm,
} from './helpers.ts';

function onlySolution(solutions: Array<Solution>): Solution {
  expect(solutions).toHaveLength(1);
  return solutions[0]!;
}

function buildAcyclicChain(targets: Array<Term | null>): ReturnType<typeof substitution> {
  const entries: Array<[VariableTerm, Term]> = [];
  for (const [index, target] of targets.entries()) {
    const key = var_(`v${index}`, index);
    if (target !== null) {
      entries.push([key, target]);
    } else if (index + 1 < targets.length) {
      entries.push([key, con('value', 'succ', [var_(`v${index + 1}`, index + 1)])]);
    }
  }
  return substitution(entries);
}

function containsAnyKey(term: Term, keys: Array<VariableTerm>): boolean {
  if (term.is === 'lit') return false;
  if (term.is === 'var') {
    return keys.some(key => key.id === term.id && key.counter === term.counter);
  }
  return term.args.some(arg => containsAnyKey(arg, keys));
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
    expect.assert(log !== undefined, 'Expected one rule log.');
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

describe('wrapLogs control flow', () => {
  it('should return no solutions when the wrapped goal fails', () => {
    const wrapped = wrapLogs('failing-rule', 'rel', [], eq(lit('a'), lit('b')));

    const solutions = run(1, wrapped);

    expect(solutions).toEqual([]);
  });

  it('should attach the wrapped rule log to every solution in a disjunction', () => {
    const x = var_('x', 0);
    const firstBranch = wrapLogs('branch-a', 'sub', [x], eq(x, lit('a')));
    const secondBranch = wrapLogs('branch-b', 'sub', [x], eq(x, lit('b')));
    const wrapped = wrapLogs('outer', 'rel', [x], disjN(firstBranch, secondBranch));

    const solutions = run(2, wrapped);

    expect(solutions).toHaveLength(2);
    expect(solutions.map(solution => solution.log)).toEqual([
      [
        {
          rule: 'outer',
          relation: 'rel',
          args: [x],
          premises: [{ rule: 'branch-a', relation: 'sub', args: [x], premises: [] }],
        },
      ],
      [
        {
          rule: 'outer',
          relation: 'rel',
          args: [x],
          premises: [{ rule: 'branch-b', relation: 'sub', args: [x], premises: [] }],
        },
      ],
    ]);
  });

  it('should preserve logs when wrapping a delayed goal', () => {
    const x = var_('x', 0);
    const wrapped = wrapLogs(
      'delayed-rule',
      'rel',
      [x],
      delay(state => eq(x, lit('delayed-value'))(state)),
    );

    const solution = onlySolution(run(1, wrapped));

    expect(solution.log).toEqual([
      { rule: 'delayed-rule', relation: 'rel', args: [x], premises: [] },
    ]);
    expect(resolveTerm(x, solution.subst)).toEqual(lit('delayed-value'));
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
      args: [lit('literal-value'), x, con('value', 'pair', [y, lit('nested-literal')])],
      premises: [
        {
          rule: 'premise-rule',
          relation: 'premise-relation',
          args: [z, con('value', 'zero', [])],
          premises: [],
        },
      ],
    };
    const subst = substitution([
      [x, lit('x-value')],
      [y, con('value', 'zero', [])],
      [z, lit('z-value')],
    ]);

    const resolved = walkLog(log, subst);

    expect(resolved).toEqual({
      rule: 'root-rule',
      relation: 'root-relation',
      args: [
        lit('literal-value'),
        lit('x-value'),
        con('value', 'pair', [con('value', 'zero', []), lit('nested-literal')]),
      ],
      premises: [
        {
          rule: 'premise-rule',
          relation: 'premise-relation',
          args: [lit('z-value'), con('value', 'zero', [])],
          premises: [],
        },
      ],
    });
  });

  it('should leave unbound variables unchanged', () => {
    const unbound = var_('u', 0);
    const bound = var_('b', 1);
    const log: RuleLog = {
      rule: 'rule',
      relation: 'rel',
      args: [unbound, con('value', 'succ', [unbound]), bound],
      premises: [],
    };
    const subst = substitution([[bound, lit('resolved')]]);

    const resolved = walkLog(log, subst);

    expect(resolved.args).toEqual([unbound, con('value', 'succ', [unbound]), lit('resolved')]);
  });
});

describe('toIdempotent direct and chained bindings', () => {
  it('should resolve a direct binding', () => {
    const x = var_('x', 0);
    const subst = substitution([[x, lit('value')]]);

    const result = toIdempotent(subst);

    expect(result.lastKey(key => key.id === x.id && key.counter === x.counter)).toEqual(
      lit('value'),
    );
  });

  it('should resolve a binding nested in a constructor', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const subst = substitution([
      [x, con('value', 'succ', [y])],
      [y, lit('nested-value')],
    ]);

    const result = toIdempotent(subst);

    expect(result.lastKey(key => key.id === x.id && key.counter === x.counter)).toEqual(
      con('value', 'succ', [lit('nested-value')]),
    );
    expect(result.lastKey(key => key.id === y.id && key.counter === y.counter)).toEqual(
      lit('nested-value'),
    );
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

    for (const variable of [x, y, z]) {
      expect(
        result.lastKey(key => key.id === variable.id && key.counter === variable.counter),
      ).toEqual(lit('chained-value'));
    }
  });
});

describe('toIdempotent properties', () => {
  it.prop([
    fc.array(fc.oneof(litArb, fc.constant<Term | null>(null)), { minLength: 1, size: '-1' }),
  ])('should not change resolved bindings when applied a second time', targets => {
    const subst = buildAcyclicChain(targets);

    const once = toIdempotent(subst);
    const twice = toIdempotent(once);

    for (const [index] of targets.entries()) {
      const key = var_(`v${index}`, index);
      expect(resolveTerm(key, twice)).toEqual(resolveTerm(key, once));
    }
  });

  it.prop([
    fc.array(fc.oneof(litArb, fc.constant<Term | null>(null)), { minLength: 1, size: '-1' }),
  ])('should preserve resolution and eliminate bound keys from values', targets => {
    const subst = buildAcyclicChain(targets);

    const idempotent = toIdempotent(subst);
    const boundKeys = idempotent.data.map(entry => entry.key);

    for (const entry of idempotent.data) {
      expect(resolveTerm(entry.key, idempotent)).toEqual(resolveTerm(entry.key, subst));
      expect(containsAnyKey(entry.value, boundKeys)).toBe(false);
    }
  });
});
