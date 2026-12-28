import 'vitest';
import type { QueryResultSolution } from '@justify/core';
import { expect } from 'vitest';

import { cleanConstraints, walkLog, type run, type Term } from './mk.ts';

type Solution = ReturnType<typeof run>[number];
type VariableTerm = Extract<Term, { is: 'var' }>;

declare module 'vitest' {
  interface Matchers<R, T> {
    toHaveBindings: (expected: Array<[VariableTerm, Term]>) => R;
    toHaveNoCleanedConstraints: () => R;
    toFailWithFatalError: (expected?: string | RegExp) => R;
  }
}

function resolveTerm(term: Term, subst: Solution['subst']): Term {
  return walkLog({ rule: '', relation: '', args: [term], premises: [] }, subst).args[0]!;
}

function sameVar(a: VariableTerm, b: VariableTerm): boolean {
  return a.id === b.id && a.counter === b.counter;
}

function collectVars(term: Term, out: Array<VariableTerm>): void {
  if (term.is === 'var') {
    out.push(term);
  } else if (term.is === 'con') {
    for (const arg of term.args) {
      collectVars(arg, out);
    }
  }
}

function addReachableVars(
  term: Term,
  subst: Solution['subst'],
  visited: Set<string>,
  out: Array<VariableTerm>,
): void {
  const vars: Array<VariableTerm> = [];
  collectVars(term, vars);
  for (const variable of vars) {
    const token = `${variable.id}:${variable.counter}`;
    if (!visited.has(token)) {
      visited.add(token);
      out.push(variable);
      const next = subst.lastKey(key => sameVar(key, variable));
      if (next !== null) {
        addReachableVars(next, subst, visited, out);
      }
    }
  }
}

function mentionedVars(
  expected: Array<[VariableTerm, Term]>,
  subst: Solution['subst'],
): Array<VariableTerm> {
  const vars: Array<VariableTerm> = [];
  const visited = new Set<string>();
  for (const [key, value] of expected) {
    addReachableVars(key, subst, visited, vars);
    addReachableVars(value, subst, visited, vars);
  }
  return vars;
}

expect.extend({
  toHaveBindings(solution: Solution, expected: Array<[VariableTerm, Term]>) {
    const { isNot, utils, equals } = this;
    const { subst } = solution;
    const resolvedExpected = expected.map(([key, value]) => ({
      key,
      actual: resolveTerm(key, subst),
      expected: resolveTerm(value, subst),
    }));
    const mentioned = mentionedVars(expected, subst);
    const extraBindings = subst.data.filter(
      entry => !mentioned.some(variable => sameVar(entry.key, variable)),
    );
    const allMatch = resolvedExpected.every(item => equals(item.actual, item.expected));
    const pass =
      expected.length === 0 ? subst.data.length === 0 : allMatch && extraBindings.length === 0;

    return {
      pass,
      message: () => {
        if (isNot) {
          return `Expected solution not to have bindings matching ${utils.printExpected(expected)}, but received ${utils.printReceived(subst.data)}.`;
        }
        return `Expected solution bindings to resolve to match:\n${utils.printDiffOrStringify(
          expected,
          { resolved: resolvedExpected, extraBindings },
        )}`;
      },
    };
  },

  toHaveNoCleanedConstraints(solution: Solution) {
    const { isNot, utils } = this;
    const cleaned = cleanConstraints(solution.constraints, solution.subst);
    const pass = cleaned.neq.length === 0 && cleaned.not_con.length === 0;

    return {
      pass,
      message: () => {
        if (isNot) {
          return `Expected solution to have remaining cleaned constraints, but both neq and not_con were empty.`;
        }
        return `Expected no cleaned constraints.\n${utils.printDiffOrStringify(
          { neq: [], not_con: [] },
          cleaned,
        )}`;
      },
    };
  },

  toFailWithFatalError(result: Array<QueryResultSolution> | string, expected?: string | RegExp) {
    const { isNot, utils } = this;
    const isString = typeof result === 'string';
    let matchesExpected = true;
    if (isString && expected !== undefined) {
      matchesExpected =
        typeof expected === 'string' ? result.includes(expected) : expected.test(result);
    }
    const pass = isString && matchesExpected;

    return {
      pass,
      message: () => {
        if (isNot) {
          const suffix = expected === undefined ? '' : ` matching ${utils.printExpected(expected)}`;
          return `Expected query not to fail with a fatal error${suffix}, but received ${utils.printReceived(result)}.`;
        }
        if (!isString) {
          return `Expected query to fail with a fatal error string, but received ${utils.printReceived(result)}.`;
        }
        return `Expected fatal error string to match ${utils.printExpected(expected)}, but received ${utils.printReceived(result)}.`;
      },
    };
  },
});
