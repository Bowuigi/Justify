import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import { cleanConstraints, conjN, eq, notCon, run } from '../mk.ts';
import {
  con,
  conWithArgs,
  emptySubst,
  fromArb,
  lit,
  litArb,
  resolveTerm,
  substitution,
  tagArb,
  termArb,
  var_,
  varArb,
} from './helpers.ts';

const zero = con('value', 'zero', []);
const forbidden = con('value', 'succ', [zero]);

describe('notCon matching and mismatching', () => {
  it('should leave a pending constraint for an unbound variable', () => {
    const x = var_('x', 0);

    const solutions = run(1, notCon('value', 'succ', x));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!.constraints.not_con).toEqual([{ from: 'value', tag: 'succ', term: x }]);
  });

  it('should leave a pending constraint for a constructor argument before cleaning', () => {
    const x = var_('x', 0);
    const term = con('value', 'pair', [x, zero]);

    const solutions = run(1, notCon('value', 'succ', term));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!.constraints.not_con).toEqual([{ from: 'value', tag: 'succ', term }]);
  });

  it('should fail when the term is already the forbidden constructor', () => {
    const solutions = run(1, notCon('value', 'succ', forbidden));

    expect(solutions).toEqual([]);
  });

  it('should succeed when the tag matches but the syntax category differs', () => {
    const sameTagOtherFrom = con('other', 'succ', [zero]);

    const solutions = run(1, notCon('value', 'succ', sameTagOtherFrom));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!).toHaveNoCleanedConstraints();
  });
});

describe('notCon deferred resolution', () => {
  it('should reject a later binding to the forbidden constructor', () => {
    const x = var_('x', 0);

    const solutions = run(1, conjN(notCon('value', 'succ', x), eq(x, forbidden)));

    expect(solutions).toEqual([]);
  });

  it('should prune a constraint after binding to a different constructor', () => {
    const x = var_('x', 0);

    const solutions = run(1, conjN(notCon('value', 'succ', x), eq(x, zero)));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!).toHaveNoCleanedConstraints();
  });

  it('should prune a partially resolved constraint when the outer constructor differs', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const term = con('value', 'pair', [x, y]);

    const solutions = run(1, conjN(notCon('value', 'succ', term), eq(x, lit('a'))));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!).toHaveNoCleanedConstraints();
  });
});

describe('cleanConstraints for not_con', () => {
  it('should prune a constructor with a different tag', () => {
    const constraint = { from: 'bool', tag: 'true', term: con('bool', 'false', []) };

    const cleaned = cleanConstraints({ neq: [], not_con: [constraint] }, emptySubst);

    expect(cleaned.not_con).toEqual([]);
  });

  it('should prune a constructor with a different syntax category', () => {
    const constraint = { from: 'bool', tag: 'true', term: con('nat', 'true', []) };

    const cleaned = cleanConstraints({ neq: [], not_con: [constraint] }, emptySubst);

    expect(cleaned.not_con).toEqual([]);
  });

  it('should keep a constraint whose term is still an unbound variable', () => {
    const constraint = { from: 'bool', tag: 'true', term: var_('x', 0) };

    const cleaned = cleanConstraints({ neq: [], not_con: [constraint] }, emptySubst);

    expect(cleaned.not_con).toEqual([constraint]);
  });

  it('should resolve a variable through a non-empty substitution before pruning or keeping', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const constraint = { from: 'value', tag: 'succ', term: x };

    const pruned = cleanConstraints({ neq: [], not_con: [constraint] }, substitution([[x, zero]]));
    const retargeted = cleanConstraints({ neq: [], not_con: [constraint] }, substitution([[x, y]]));

    expect(pruned.not_con).toEqual([]);
    expect(retargeted.not_con).toEqual([{ from: 'value', tag: 'succ', term: y }]);
  });
});

describe('notCon properties', () => {
  it.prop([
    fc
      .tuple(fromArb, tagArb)
      .chain(([from, tag]) => conWithArgs(from, tag, termArb).map(term => ({ from, tag, term }))),
  ])('should reject any constructor matching both source and tag', ({ from, tag, term }) => {
    const solutions = run(1, notCon(from, tag, term));

    expect(solutions).toEqual([]);
  });

  it.prop([
    fc.tuple(fromArb, tagArb).chain(([from, tag]) => {
      const otherFrom = from === 'other' ? 'value' : 'other';
      return conWithArgs(otherFrom, tag, termArb).map(term => ({ from, tag, term }));
    }),
  ])(
    'should accept and clean any constructor whose source differs even with the same tag',
    ({ from, tag, term }) => {
      const solutions = run(1, notCon(from, tag, term));

      expect(solutions).toHaveLength(1);
      expect(solutions[0]!).toHaveNoCleanedConstraints();
    },
  );

  it.prop([fromArb, tagArb, litArb])(
    'should accept and clean any literal term',
    (from, tag, literal) => {
      const solutions = run(1, notCon(from, tag, literal));

      expect(solutions).toHaveLength(1);
      expect(solutions[0]!).toHaveNoCleanedConstraints();
    },
  );

  it.prop([fromArb, tagArb, varArb, termArb])(
    'should behave the same whether notCon runs before or after eq',
    (from, tag, variable, bound) => {
      const notConFirst = run(1, conjN(notCon(from, tag, variable), eq(variable, bound)));
      const eqFirst = run(1, conjN(eq(variable, bound), notCon(from, tag, variable)));

      expect(notConFirst.length).toBe(eqFirst.length);
      if (notConFirst.length === 1) {
        expect(resolveTerm(variable, notConFirst[0]!.subst)).toEqual(
          resolveTerm(variable, eqFirst[0]!.subst),
        );
        expect(cleanConstraints(notConFirst[0]!.constraints, notConFirst[0]!.subst)).toEqual(
          cleanConstraints(eqFirst[0]!.constraints, eqFirst[0]!.subst),
        );
      }
    },
  );
});
