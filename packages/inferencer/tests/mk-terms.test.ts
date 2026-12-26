import { fc, it } from '@fast-check/vitest';
import type { Term as STerm } from '@justify/core';
import { describe, expect } from 'vitest';

import { conjN, convertTermWithPool, eq, fresh, run, type VarPool } from '../mk.ts';
import {
  con,
  conContainingVarArb,
  fromArb,
  groundTermArb,
  lit,
  termArb,
  var_,
  varArb,
} from './helpers.ts';

fc.configureGlobal({ seed: 2026 });

function captureError(callback: () => unknown): unknown {
  try {
    callback();
  } catch (error: unknown) {
    return error;
  }
  throw new Error('Expected the callback to throw.');
}

describe('convertTermWithPool', () => {
  it('should convert a literal reference to a literal term', () => {
    const term = convertTermWithPool({ is: 'ref', to: 'var' }, {}, ['var']);

    expect(term).toEqual({ is: 'lit', id: 'var' });
  });

  it('should return the existing variable instance from the pool', () => {
    const pooledVariable = var_('x', 3);
    const pool: VarPool = { x: pooledVariable };

    const term = convertTermWithPool({ is: 'ref', to: 'x' }, pool, []);

    expect(term).toBe(pooledVariable);
  });

  it('should throw UnboundIdentifierError with available names for an unbound reference', () => {
    const pool: VarPool = { x: var_('x', 0) };

    const error = captureError(() =>
      convertTermWithPool({ is: 'ref', to: 'missing' }, pool, ['var']),
    );

    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: 'UnboundIdentifierError',
      message: expect.stringContaining("Unbound identifier 'missing'"),
      variable: 'missing',
      variableList: ['x'],
      literalList: ['var'],
    });
  });
});

describe('convertTermWithPool constructors', () => {
  it('should recursively convert nested constructor arguments', () => {
    const pooledVariable = var_('x', 3);
    const pool: VarPool = { x: pooledVariable };
    const sterm: STerm = {
      is: 'con',
      from: 'term',
      tag: 'pair',
      args: [
        { is: 'ref', to: 'x' },
        {
          is: 'con',
          from: 'term',
          tag: 'unit',
          args: [
            { is: 'ref', to: 'x' },
            { is: 'ref', to: 'var' },
          ],
        },
      ],
    };

    const term = convertTermWithPool(sterm, pool, ['var']);

    expect(term).toEqual({
      is: 'con',
      from: 'term',
      tag: 'pair',
      args: [
        pooledVariable,
        {
          is: 'con',
          from: 'term',
          tag: 'unit',
          args: [pooledVariable, { is: 'lit', id: 'var' }],
        },
      ],
    });
  });
});

describe('eq unification', () => {
  it('should bind a variable to another term', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);

    const solutions = run(1, eq(x, y));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]?.subst.data).toEqual([{ key: x, value: y }]);
  });

  it('should unify variables inside nested constructors', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const left = con('term', 'pair', [x, con('term', 'succ', [y])]);
    const right = con('term', 'pair', [lit('first'), con('term', 'succ', [lit('second')])]);

    const solutions = run(1, eq(left, right));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]?.subst.data).toEqual([
      { key: x, value: lit('first') },
      { key: y, value: lit('second') },
    ]);
  });

  it('should stop unifying remaining arguments after an earlier argument fails', () => {
    const left = con('term', 'pair', [lit('a'), var_('x', 0)]);
    const right = con('term', 'pair', [lit('b'), var_('y', 1)]);

    const solutions = run(1, eq(left, right));

    expect(solutions).toEqual([]);
  });
});

describe('eq failures and occurs check', () => {
  it('should fail for mismatched literals', () => {
    const solutions = run(1, eq(lit('var'), lit('false')));

    expect(solutions).toHaveLength(0);
  });

  it('should fail for constructors with different tags', () => {
    const left = con('term', 'unit', []);
    const right = con('term', 'pair', []);

    const solutions = run(1, eq(left, right));

    expect(solutions).toHaveLength(0);
  });

  it('should fail for constructors with different sources and identical tags and args', () => {
    const left = con('term', 'succ', [lit('a')]);
    const right = con('other', 'succ', [lit('a')]);

    const solutions = run(1, eq(left, right));

    expect(solutions).toEqual([]);
  });

  it('should fail for an indirect nested recursive binding', () => {
    const x = var_('x', 0);
    const y = var_('y', 1);
    const recursive = con('term', 'succ', [con('term', 'succ', [x])]);

    const solutions = run(1, conjN(eq(x, y), eq(y, recursive)));

    expect(solutions).toEqual([]);
  });
});

describe('eq properties', () => {
  it.prop([termArb])('should satisfy reflexivity with an empty substitution', term => {
    const solutions = run(1, eq(term, term));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]?.subst.data).toEqual([]);
  });

  it.prop([termArb, termArb])('should satisfy symmetry of unifiability', (left, right) => {
    const forward = run(1, eq(left, right));
    const backward = run(1, eq(right, left));

    expect(forward.length).toBe(backward.length);
  });

  it.prop([termArb, termArb])(
    'should satisfy idempotence without adding extra bindings',
    (left, right) => {
      const once = run(1, eq(left, right));
      const twice = run(1, conjN(eq(left, right), eq(left, right)));

      expect(twice.map(sol => sol.subst.data)).toEqual(once.map(sol => sol.subst.data));
    },
  );

  it.prop([varArb.chain(target => fc.tuple(fc.constant(target), conContainingVarArb(target)))])(
    'should reject every direct or nested occurs-check cycle',
    ([target, recursive]) => {
      const solutions = run(1, eq(target, recursive));

      expect(solutions).toEqual([]);
    },
  );

  it.prop([groundTermArb, fromArb])('should fail when constructor sources differ', (arg, from) => {
    const otherFrom = from === 'other' ? 'term' : 'other';
    const left = con(from, 'succ', [arg]);
    const right = con(otherFrom, 'succ', [arg]);

    const solutions = run(1, eq(left, right));

    expect(solutions).toEqual([]);
  });
});

describe('fresh', () => {
  it('should keep variables from separate fresh scopes distinct', () => {
    let outerPool: VarPool = {};
    let innerPool: VarPool = {};

    const solutions = run(
      1,
      fresh(['x'], outer => {
        outerPool = outer;
        return fresh(['x'], inner => {
          innerPool = inner;
          return eq(outer.x!, inner.x!);
        });
      }),
    );

    expect(outerPool.x).toEqual(var_('x', 0));
    expect(innerPool.x).toEqual(var_('x', 1));
    expect(solutions[0]?.subst.data).toEqual([{ key: outerPool.x!, value: innerPool.x! }]);
  });

  it.prop([fc.uniqueArray(fc.constantFrom('a', 'b', 'c', 'd', 'e'))])(
    'should allocate consecutive counters and advance state counter',
    ids => {
      let capturedPool: VarPool = {};

      const solutions = run(
        1,
        fresh(ids, pool => {
          capturedPool = pool;
          return conjN();
        }),
      );

      expect(solutions[0]?.counter).toBe(ids.length);
      expect(ids.map(id => capturedPool[id])).toEqual(ids.map((id, index) => var_(id, index)));
    },
  );
});
