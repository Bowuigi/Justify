import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import { AssocArray } from '../assoc-array.ts';
import { cleanConstraints, conjN, eq, notCon, run, type Term } from '../mk.ts';
import {
  con,
  fromArb,
  lit,
  litArb,
  tagArb,
  termArb,
  var_,
  varArb,
  type VariableTerm,
} from './helpers.ts';

fc.configureGlobal({ seed: 2026 });

const forbidden = con('value', 'succ', []);
const other = con('value', 'zero', []);

describe('notCon matching and mismatching', () => {
  it('should leave a pending constraint for an unbound variable', () => {
    const x = var_('x', 0);

    const solutions = run(1, notCon('value', 'succ', x));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!.constraints.not_con).toEqual([{ from: 'value', tag: 'succ', term: x }]);
  });

  it('should leave a pending constraint for a constructor argument before cleaning', () => {
    const x = var_('x', 0);
    const term = con('value', 'pair', [x]);

    const solutions = run(1, notCon('value', 'succ', term));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!.constraints.not_con).toEqual([{ from: 'value', tag: 'succ', term }]);
  });

  it('should fail when the term is already the forbidden constructor', () => {
    const solutions = run(1, notCon('value', 'succ', forbidden));

    expect(solutions).toEqual([]);
  });

  it('should succeed when the tag matches but the syntax category differs', () => {
    const sameTagOtherFrom = con('other', 'succ', []);

    const solutions = run(1, notCon('value', 'succ', sameTagOtherFrom));

    expect(solutions).toHaveLength(1);
    const cleaned = cleanConstraints(solutions[0]!.constraints, solutions[0]!.subst);
    expect(cleaned.not_con).toEqual([]);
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

    const solutions = run(1, conjN(notCon('value', 'succ', x), eq(x, other)));

    expect(solutions).toHaveLength(1);
    const cleaned = cleanConstraints(solutions[0]!.constraints, solutions[0]!.subst);
    expect(cleaned.not_con).toEqual([]);
  });

  it('should prune a partially resolved constraint when the outer constructor differs', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const term = con('value', 'pair', [x, y]);

    const solutions = run(1, conjN(notCon('value', 'succ', term), eq(x, lit('a'))));

    expect(solutions).toHaveLength(1);
    const cleaned = cleanConstraints(solutions[0]!.constraints, solutions[0]!.subst);
    expect(cleaned.not_con).toEqual([]);
  });
});

describe('notCon properties', () => {
  it.prop([fromArb, tagArb, fc.array(termArb, { maxLength: 2 })])(
    'should reject any constructor matching both source and tag',
    (from, tag, args) => {
      const solutions = run(1, notCon(from, tag, con(from, tag, args)));

      expect(solutions).toEqual([]);
    },
  );

  it.prop([fromArb, tagArb, fc.array(termArb, { maxLength: 2 })])(
    'should accept and clean any constructor whose source differs even with the same tag',
    (from, tag, args) => {
      const otherFrom = from === 'other' ? 'value' : 'other';

      const solutions = run(1, notCon(from, tag, con(otherFrom, tag, args)));

      expect(solutions).toHaveLength(1);
      const cleaned = cleanConstraints(solutions[0]!.constraints, solutions[0]!.subst);
      expect(cleaned.not_con).toEqual([]);
    },
  );

  it.prop([fromArb, tagArb, litArb])(
    'should accept and clean any literal term',
    (from, tag, literal) => {
      const solutions = run(1, notCon(from, tag, literal));

      expect(solutions).toHaveLength(1);
      const cleaned = cleanConstraints(solutions[0]!.constraints, solutions[0]!.subst);
      expect(cleaned.not_con).toEqual([]);
    },
  );

  it.prop([fromArb, tagArb, varArb, termArb])(
    'should behave the same whether notCon runs before or after eq',
    (from, tag, variable, bound) => {
      const notConFirst = run(1, conjN(notCon(from, tag, variable), eq(variable, bound)));
      const eqFirst = run(1, conjN(eq(variable, bound), notCon(from, tag, variable)));

      expect(notConFirst.length).toBe(eqFirst.length);
    },
  );
});

describe('cleanConstraints for not_con', () => {
  const emptySubst = new AssocArray<VariableTerm, Term>([]);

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
});
