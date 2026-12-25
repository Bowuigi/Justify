import { describe, expect, it } from 'vitest';

import { AssocArray } from '../assoc-array.ts';
import { cleanConstraints, conjN, eq, notCon, run, type Term } from '../mk.ts';
import { con, lit, var_, type VariableTerm } from './helpers.ts';

const forbidden = con('value', 'succ', []);
const other = con('value', 'zero', []);

describe('notCon with an unresolved term', () => {
  it('leaves a pending constraint for an unbound variable', () => {
    const x = var_('x', 0);

    const solutions = run(1, notCon('value', 'succ', x));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!.constraints.not_con).toEqual([{ from: 'value', tag: 'succ', term: x }]);
  });

  it('leaves a pending constraint for a constructor argument before cleaning', () => {
    const x = var_('x', 0);
    const term = con('value', 'pair', [x]);

    const solutions = run(1, notCon('value', 'succ', term));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!.constraints.not_con).toEqual([{ from: 'value', tag: 'succ', term }]);
  });

  it('succeeds immediately for a different constructor', () => {
    const solutions = run(1, notCon('value', 'succ', other));

    expect(solutions).toHaveLength(1);
  });

  it('succeeds immediately for a literal', () => {
    const solutions = run(1, notCon('value', 'succ', lit('a')));

    expect(solutions).toHaveLength(1);
  });
});

describe('notCon with an equal term', () => {
  it('fails when the term is already the forbidden constructor', () => {
    const solutions = run(1, notCon('value', 'succ', forbidden));

    expect(solutions).toEqual([]);
  });

  it('rejects a later binding that makes the term the forbidden constructor', () => {
    const x = var_('x', 0);

    const solutions = run(1, conjN(notCon('value', 'succ', x), eq(x, forbidden)));

    expect(solutions).toEqual([]);
  });

  it('rejects an earlier binding that makes the term the forbidden constructor', () => {
    const x = var_('x', 0);

    const solutions = run(1, conjN(eq(x, forbidden), notCon('value', 'succ', x)));

    expect(solutions).toEqual([]);
  });
});

describe('notCon constraint resolution', () => {
  it('removes the constraint when the term is bound to a different constructor', () => {
    const x = var_('x', 0);

    const solutions = run(1, conjN(notCon('value', 'succ', x), eq(x, other)));

    expect(solutions).toHaveLength(1);
    const cleaned = cleanConstraints(solutions[0]!.constraints, solutions[0]!.subst);
    expect(cleaned.not_con).toEqual([]);
  });

  it('removes the constraint when the term is bound to a literal', () => {
    const x = var_('x', 0);

    const solutions = run(1, conjN(notCon('value', 'succ', x), eq(x, lit('a'))));

    expect(solutions).toHaveLength(1);
    const cleaned = cleanConstraints(solutions[0]!.constraints, solutions[0]!.subst);
    expect(cleaned.not_con).toEqual([]);
  });

  it('prunes a partially resolved constraint when the outer constructor already differs', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const term = con('value', 'pair', [x, y]);

    const solutions = run(1, conjN(notCon('value', 'succ', term), eq(x, lit('a'))));

    expect(solutions).toHaveLength(1);
    const cleaned = cleanConstraints(solutions[0]!.constraints, solutions[0]!.subst);
    expect(cleaned.not_con).toEqual([]);
  });
});

describe('cleanConstraints for not_con', () => {
  const emptySubst = new AssocArray<VariableTerm, Term>([]);

  it('prunes not_con with a ground constructor of a different tag', () => {
    const constraint = { from: 'bool', tag: 'true', term: con('bool', 'false', []) };

    const cleaned = cleanConstraints({ neq: [], not_con: [constraint] }, emptySubst);

    expect(cleaned.not_con).toEqual([]);
  });

  it('prunes not_con with a constructor from a different syntax category', () => {
    const constraint = { from: 'bool', tag: 'true', term: con('nat', 'zero', []) };

    const cleaned = cleanConstraints({ neq: [], not_con: [constraint] }, emptySubst);

    expect(cleaned.not_con).toEqual([]);
  });

  it('prunes not_con with a different constructor even when its arguments contain variables', () => {
    const constraint = {
      from: 'bool',
      tag: 'true',
      term: con('value', 'pair', [var_('x', 0), var_('y', 1)]),
    };

    const cleaned = cleanConstraints({ neq: [], not_con: [constraint] }, emptySubst);

    expect(cleaned.not_con).toEqual([]);
  });

  it('keeps not_con when the term is still an unbound variable', () => {
    const constraint = { from: 'bool', tag: 'true', term: var_('x', 0) };

    const cleaned = cleanConstraints({ neq: [], not_con: [constraint] }, emptySubst);

    expect(cleaned.not_con).toEqual([constraint]);
  });
});
