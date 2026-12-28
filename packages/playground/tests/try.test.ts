import { it as fcIt } from '@fast-check/vitest';
import type { Derivation, DerivationTerm, Query, System } from '@justify/core';
import type * as Inferencer from '@justify/inferencer';
import { drvCon, drvLit, drvVar, makeRelation, makeSystem } from '@justify/test-utils/builders.ts';
import { loadSystemJson } from '@justify/test-utils/examples.ts';
import { describe, expect, it, vi } from 'vitest';

import { tryQuery } from '../lib/try.ts';
import { createQuery, createSolution, whitespaceArb } from './helpers.ts';

const performed = vi.hoisted(() => ({
  performQuery: vi.fn(),
  realPerformQuery: null as typeof Inferencer.performQuery | null,
}));

vi.mock('@justify/inferencer', async importOriginal => {
  const actual = await importOriginal<typeof Inferencer>();
  performed.realPerformQuery = actual.performQuery;
  return {
    ...actual,
    performQuery: performed.performQuery,
  };
});

const system: System = makeSystem({
  description: 'Test System',
  syntax: {
    number: {
      description: 'Natural number',
      suggestions: [],
      grammar: [
        { id: 'zero', description: 'Zero', tex_parts: ['0'], fixity: 'none', arguments: [] },
        {
          id: 'succ',
          description: 'Successor',
          tex_parts: ['S'],
          fixity: 'prefix',
          arguments: [{ from: 'number', id: 'n', tex: 'n' }],
        },
      ],
    },
  },
  relations: {
    add: makeRelation({
      description: 'Add',
      tex_parts: ['+'],
      arguments: [
        { from: 'number', id: 'n', tex: 'n' },
        { from: 'number', id: 'm', tex: 'm' },
        { from: 'number', id: 'k', tex: 'k' },
      ],
    }),
  },
});

const validQuery: Query = createQuery({
  variables: { p: 'p', q: 'q', k: 'k' },
  args: [
    { is: 'ref', to: 'p' },
    { is: 'ref', to: 'q' },
    { is: 'ref', to: 'k' },
  ],
});

const validQueryText = JSON.stringify(validQuery);
const zeroTerm: DerivationTerm = drvCon('zero', [], 'number');
const oneTerm: DerivationTerm = drvCon('succ', [zeroTerm], 'number');
const twoTerm: DerivationTerm = drvCon('succ', [oneTerm], 'number');

function throwNonError(): never {
  const value: unknown = 'string error';
  throw value;
}

describe('tryQuery invalid', () => {
  it('should return invalid for malformed JSON without calling the inferencer', () => {
    const outcome = tryQuery('{ not json', system);

    expect.assert(outcome.status === 'invalid');
    expect(outcome.diagnostics.length).toBeGreaterThan(0);
    expect(outcome.diagnostics[0]!.source).toBe('<query>');
    expect(performed.performQuery).not.toHaveBeenCalled();
  });

  it('should return invalid for a semantically invalid query without calling the inferencer', () => {
    const bad = { ...validQuery, relation: 'no_such_relation' };

    const outcome = tryQuery(JSON.stringify(bad), system);

    expect.assert(outcome.status === 'invalid');
    expect(outcome.diagnostics.length).toBeGreaterThan(0);
    expect(outcome.diagnostics[0]!.source).toBe('<query>');
    expect(performed.performQuery).not.toHaveBeenCalled();
  });

  fcIt.prop([whitespaceArb])(
    'should return empty for any whitespace-only query string',
    whitespace => {
      const outcome = tryQuery(whitespace, system);

      expect(outcome.status).toBe('empty');
      expect(performed.performQuery).not.toHaveBeenCalled();
    },
  );
});

describe('tryQuery execution and bindings', () => {
  it('should call performQuery with the parsed query and system', () => {
    performed.performQuery.mockReturnValue([]);

    tryQuery(validQueryText, system);

    expect(performed.performQuery).toHaveBeenCalledTimes(1);
    expect(performed.performQuery).toHaveBeenCalledWith(system, validQuery);
  });

  it('should return success with solutions converted to bindings and null derivation TeX', () => {
    performed.performQuery.mockReturnValue([createSolution({ p: zeroTerm })]);

    const outcome = tryQuery(validQueryText, system);

    expect.assert(outcome.status === 'success');
    expect(outcome.solutions[0]!.bindings).toEqual([
      { id: 'p', texId: 'p', texValue: String.raw`\jgNumberZero{}` },
    ]);
    expect(outcome.solutions[0]!.derivationTeX).toBeNull();
  });

  it('should extract non-null derivationTeX when a solution includes a derivation', () => {
    const derivation: Derivation = {
      relation: 'add',
      rule: 'base',
      args: [zeroTerm, zeroTerm, zeroTerm],
      premises: [],
    };
    performed.performQuery.mockReturnValue([createSolution({ p: zeroTerm }, { derivation })]);

    const outcome = tryQuery(validQueryText, system);

    expect.assert(outcome.status === 'success');
    expect(outcome.solutions[0]!.derivationTeX).toBe(
      String.raw`\jyTree{base}{}{\jrAdd{\jgNumberZero{}}{\jgNumberZero{}}{\jgNumberZero{}}}`,
    );
  });

  it('should run a query through the real inferencer against base-system', () => {
    expect.assert(performed.realPerformQuery !== null);
    performed.performQuery.mockImplementationOnce(performed.realPerformQuery);
    const baseJson = loadSystemJson('base-system');
    const query = createQuery({ max_results: 1 });

    const outcome = tryQuery(JSON.stringify(query), baseJson);

    expect.assert(outcome.status === 'success');
    expect(outcome.solutions).toHaveLength(1);
    expect(outcome.solutions[0]!.bindings.length).toBeGreaterThan(0);
    expect(outcome.solutions[0]!.derivationTeX).toBeTypeOf('string');
  });
});

describe('tryQuery binding formatting and order', () => {
  it('should preserve the query variable TeX name in bindings', () => {
    const styledQuery: Query = {
      ...validQuery,
      variables: { p: String.raw`\mathbf{p}`, q: 'q', k: 'k' },
    };
    performed.performQuery.mockReturnValue([createSolution({ p: zeroTerm })]);

    const outcome = tryQuery(JSON.stringify(styledQuery), system);

    expect.assert(outcome.status === 'success');
    expect(outcome.solutions[0]!.bindings[0]!.texId).toBe(String.raw`\mathbf{p}`);
  });

  it('should keep distinct solutions in inferencer order', () => {
    performed.performQuery.mockReturnValue([
      createSolution({ p: zeroTerm }),
      createSolution({ p: oneTerm }),
      createSolution({ p: twoTerm }),
    ]);

    const outcome = tryQuery(validQueryText, system);

    expect.assert(outcome.status === 'success');
    expect(outcome.solutions.map(solution => solution.bindings[0]!.texValue)).toEqual([
      String.raw`\jgNumberZero{}`,
      String.raw`\jgNumberSucc{\jgNumberZero{}}`,
      String.raw`\jgNumberSucc{\jgNumberSucc{\jgNumberZero{}}}`,
    ]);
  });

  it('should map both neq and not_con constraints in a single solution', () => {
    const left = drvVar('p', 0);
    const right = drvVar('q', 0);
    performed.performQuery.mockReturnValue([
      createSolution(
        { p: zeroTerm },
        {
          constraints: {
            neq: [{ a: left, b: right }],
            not_con: [{ from: 'number', tag: 'zero', term: left }],
          },
        },
      ),
    ]);

    const outcome = tryQuery(validQueryText, system);

    expect.assert(outcome.status === 'success');
    expect(outcome.solutions[0]!.constraints).toEqual([
      { kind: 'neq', left: String.raw`p^{0}`, right: String.raw`q^{0}` },
      { kind: 'not_con', term: String.raw`p^{0}`, constructor: 'number/zero' },
    ] as const);
  });
});

describe('tryQuery unbound variables in constraints', () => {
  it('should report unbound variables referenced on either side of a neq constraint', () => {
    const unboundLeft = drvVar('p', 0);
    const unboundRight = drvVar('q', 0);
    const nestedRight = drvCon('succ', [unboundRight], 'number');
    performed.performQuery.mockReturnValue([
      createSolution(
        {},
        { constraints: { neq: [{ a: unboundLeft, b: nestedRight }], not_con: [] } },
      ),
    ]);

    const outcome = tryQuery(validQueryText, system);

    expect.assert(outcome.status === 'success');
    expect(outcome.solutions[0]!.unboundVariables).toEqual([
      { id: 'p', texId: 'p' },
      { id: 'q', texId: 'q' },
    ]);
  });

  it('should handle literal terms and not_con-only unbound variables in constraints', () => {
    const litQuery: Query = { ...validQuery, literals: { n: 'n' } };
    const nested = drvCon('succ', [drvVar('p', 0)], 'number');
    performed.performQuery.mockReturnValue([
      createSolution(
        {},
        {
          constraints: {
            neq: [{ a: drvLit('n'), b: zeroTerm }],
            not_con: [{ from: 'number', tag: 'zero', term: nested }],
          },
        },
      ),
    ]);

    const outcome = tryQuery(JSON.stringify(litQuery), system);

    expect.assert(outcome.status === 'success');
    expect(outcome.solutions[0]!.unboundVariables).toEqual([{ id: 'p', texId: 'p' }]);
  });
});

describe('tryQuery fatal errors', () => {
  it('should return fatal when performQuery returns a fatal string', () => {
    performed.performQuery.mockReturnValue('Fatal error on execution (Error): boom');

    const outcome = tryQuery(validQueryText, system);

    expect.assert(outcome.status === 'fatal');
    expect(outcome.message).toContain('boom');
  });

  it('should return fatal when performQuery throws an Error', () => {
    performed.performQuery.mockImplementation(() => {
      throw new Error('kaboom');
    });

    const outcome = tryQuery(validQueryText, system);

    expect.assert(outcome.status === 'fatal');
    expect(outcome.message).toBe('kaboom');
  });

  it('should return fatal when performQuery throws a non-error value', () => {
    performed.performQuery.mockImplementation(throwNonError);

    const outcome = tryQuery(validQueryText, system);

    expect.assert(outcome.status === 'fatal');
    expect(outcome.message).toBe('string error');
  });
});
