import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import { cleanConstraints, conjN, eq, neq, notCon, run } from '../mk.ts';
import {
  con,
  conContainingVarArb,
  distinctGroundPairArb,
  emptySubst,
  lit,
  resolveTerm,
  substitution,
  termArb,
  var_,
  varArb,
  type Solution,
} from './helpers.ts';

function expectUnchangedState(solution: Solution): void {
  expect(solution).toHaveBindings([]);
  expect(solution.log).toEqual([]);
  expect(solution.counter).toBe(0);
}

describe('neq ground and bound terms', () => {
  it('should succeed with unchanged state for different literals', () => {
    const solutions = run(1, neq(lit('a'), lit('b')));

    expect(solutions).toHaveLength(1);
    expectUnchangedState(solutions[0]!);
  });

  it('should fail for equal literals', () => {
    const solutions = run(1, neq(lit('a'), lit('a')));

    expect(solutions).toEqual([]);
  });

  it('should fail for a variable bound through a chain to an equal literal', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);

    const solutions = run(1, conjN(eq(x, y), eq(y, lit('a')), neq(x, lit('a'))));

    expect(solutions).toEqual([]);
  });

  it('should fail for nested constructors that become equal after bindings', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const left = con('value', 'succ', [x]);
    const right = con('value', 'succ', [y]);

    const solutions = run(1, conjN(eq(x, lit('a')), eq(y, lit('a')), neq(left, right)));

    expect(solutions).toEqual([]);
  });
});

describe('neq deferred resolution', () => {
  it('should reject a later binding that makes a deferred constraint inconsistent', () => {
    const x = var_('x', 0);

    const solutions = run(1, conjN(neq(x, lit('a')), eq(x, lit('a'))));

    expect(solutions).toEqual([]);
  });

  it('should accept a later binding that satisfies a deferred constraint', () => {
    const x = var_('x', 0);

    const solutions = run(1, conjN(neq(x, lit('a')), eq(x, lit('b'))));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!).toHaveBindings([[x, lit('b')]]);
    expect(solutions[0]!.log).toEqual([]);
    expect(solutions[0]!.counter).toBe(0);
  });

  it('should reject a later binding that makes nested variables equal', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const left = con('value', 'succ', [x]);
    const right = con('value', 'succ', [y]);

    const solutions = run(1, conjN(neq(left, right), eq(x, y)));

    expect(solutions).toEqual([]);
  });

  it('should accept bindings that make nested variables different regardless of order', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const left = con('value', 'succ', [x]);
    const right = con('value', 'succ', [y]);

    const before = run(1, conjN(neq(left, right), eq(x, lit('a')), eq(y, lit('b'))));
    const after = run(1, conjN(eq(x, lit('a')), eq(y, lit('b')), neq(left, right)));

    expect(before).toHaveLength(1);
    expect(after).toHaveLength(1);
    expect(before[0]!).toHaveBindings([
      [x, lit('a')],
      [y, lit('b')],
    ]);
    expect(after[0]!).toHaveBindings([
      [x, lit('a')],
      [y, lit('b')],
    ]);
  });

  it('should enforce combined neq and notCon constraints on the same variable', () => {
    const x = var_('x', 0);
    const zero = con('value', 'zero', []);
    const one = con('value', 'succ', [zero]);

    const blockedByNotCon = run(1, conjN(neq(x, zero), notCon('value', 'succ', x), eq(x, one)));
    const blockedByNeq = run(1, conjN(neq(x, zero), notCon('value', 'succ', x), eq(x, zero)));
    const allowed = run(1, conjN(neq(x, zero), notCon('value', 'succ', x), eq(x, lit('ok'))));

    expect(blockedByNotCon).toEqual([]);
    expect(blockedByNeq).toEqual([]);
    expect(allowed).toHaveLength(1);
    expect(allowed[0]!).toHaveNoCleanedConstraints();
  });
});

describe('cleanConstraints for neq', () => {
  const zero = con('value', 'zero', []);
  const one = con('value', 'succ', [zero]);
  const x = var_('x', 0);
  const y = var_('y', 1);

  it('should prune an unsatisfiable constraint with identical unbound variables', () => {
    const neqPair = { a: con('value', 'pair', [x, zero]), b: con('value', 'pair', [x, one]) };

    const cleaned = cleanConstraints({ neq: [neqPair], not_con: [] }, emptySubst);

    expect(cleaned.neq).toEqual([]);
  });

  it('should prune an unsatisfiable constraint with distinct unbound variables', () => {
    const neqPair = { a: con('value', 'pair', [x, zero]), b: con('value', 'pair', [y, one]) };

    const cleaned = cleanConstraints({ neq: [neqPair], not_con: [] }, emptySubst);

    expect(cleaned.neq).toEqual([]);
  });

  it('should keep a constraint whose unbound variables can still unify', () => {
    const neqPair = { a: con('value', 'pair', [x, zero]), b: con('value', 'pair', [y, zero]) };

    const cleaned = cleanConstraints({ neq: [neqPair], not_con: [] }, emptySubst);

    expect(cleaned.neq).toEqual([neqPair]);
  });

  it('should resolve variables through a non-empty substitution before pruning or keeping', () => {
    const satisfiedPair = { a: x, b: y };
    const pendingPair = { a: con('value', 'succ', [x]), b: con('value', 'succ', [y]) };
    const prunedSubst = substitution([
      [x, zero],
      [y, one],
    ]);
    const walkedSubst = substitution([[x, lit('known')]]);

    const pruned = cleanConstraints({ neq: [satisfiedPair], not_con: [] }, prunedSubst);
    const walked = cleanConstraints({ neq: [pendingPair], not_con: [] }, walkedSubst);

    expect(pruned.neq).toEqual([]);
    expect(walked.neq).toEqual([
      { a: con('value', 'succ', [lit('known')]), b: con('value', 'succ', [y]) },
    ]);
  });
});

describe('neq properties', () => {
  it.prop([termArb])('should satisfy irreflexivity for every term', term => {
    const solutions = run(1, neq(term, term));

    expect(solutions).toEqual([]);
  });

  it.prop([termArb, termArb])('should satisfy symmetry for every pair of terms', (left, right) => {
    const forward = run(1, neq(left, right));
    const backward = run(1, neq(right, left));

    expect(forward.length).toBe(backward.length);
    if (forward.length === 1) {
      const cleanForward = cleanConstraints(forward[0]!.constraints, forward[0]!.subst);
      const cleanBackward = cleanConstraints(backward[0]!.constraints, backward[0]!.subst);
      expect(cleanForward.neq.length).toBe(cleanBackward.neq.length);
      expect(cleanForward.not_con).toEqual([]);
      expect(cleanBackward.not_con).toEqual([]);
    }
  });

  it.prop([distinctGroundPairArb])(
    'should succeed and clean away for distinct ground terms',
    ([left, right]) => {
      const solutions = run(1, neq(left, right));

      expect(solutions).toHaveLength(1);
      expectUnchangedState(solutions[0]!);
      expect(solutions[0]!).toHaveNoCleanedConstraints();
    },
  );

  it.prop([varArb.chain(target => fc.tuple(fc.constant(target), conContainingVarArb(target)))])(
    'should succeed and clean away for an occurs-check pair',
    ([target, recursive]) => {
      const solutions = run(1, neq(target, recursive));

      expect(solutions).toHaveLength(1);
      expectUnchangedState(solutions[0]!);
      expect(solutions[0]!).toHaveNoCleanedConstraints();
    },
  );

  it.prop([varArb, termArb, termArb])(
    'should behave the same whether neq runs before or after eq',
    (variable, forbidden, bound) => {
      const neqFirst = run(1, conjN(neq(variable, forbidden), eq(variable, bound)));
      const eqFirst = run(1, conjN(eq(variable, bound), neq(variable, forbidden)));

      expect(neqFirst.length).toBe(eqFirst.length);
      if (neqFirst.length === 1) {
        expect(resolveTerm(variable, neqFirst[0]!.subst)).toEqual(
          resolveTerm(variable, eqFirst[0]!.subst),
        );
        expect(cleanConstraints(neqFirst[0]!.constraints, neqFirst[0]!.subst)).toEqual(
          cleanConstraints(eqFirst[0]!.constraints, eqFirst[0]!.subst),
        );
      }
    },
  );
});
