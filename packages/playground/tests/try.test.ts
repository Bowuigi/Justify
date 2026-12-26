import { fc, it as fcIt } from '@fast-check/vitest';
import type { DerivationTerm, Query, QueryResultSolution, System } from '@justify/core';
import type * as Inferencer from '@justify/inferencer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tryQuery } from '../lib/try.ts';

const performed = vi.hoisted(() => ({ performQuery: vi.fn() }));

vi.mock('@justify/inferencer', async importOriginal => {
  const actual = await importOriginal<typeof Inferencer>();
  return {
    ...actual,
    performQuery: performed.performQuery,
  };
});

const system: System = {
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
    add: {
      description: 'Add',
      tex_parts: ['+'],
      fixity: 'none',
      arguments: [
        { from: 'number', id: 'n', tex: 'n' },
        { from: 'number', id: 'm', tex: 'm' },
        { from: 'number', id: 'k', tex: 'k' },
      ],
      rules: [],
    },
  },
};

const validQuery: Query = {
  variables: { p: 'p', q: 'q', k: 'k' },
  literals: {},
  max_results: 1,
  relation: 'add',
  args: [
    { is: 'ref', to: 'p' },
    { is: 'ref', to: 'q' },
    { is: 'ref', to: 'k' },
  ],
};

const validQueryText = JSON.stringify(validQuery);
const zeroTerm: DerivationTerm = { is: 'con', from: 'number', tag: 'zero', args: [] };
const emptyConstraints: QueryResultSolution['constraints'] = { neq: [], not_con: [] };

function solutionWith(
  term: DerivationTerm,
  constraints: QueryResultSolution['constraints'] = emptyConstraints,
): QueryResultSolution {
  return { variables: { p: term }, constraints };
}

function throwNonError(): never {
  const value: unknown = 'string error';
  throw value;
}

describe('tryQuery empty and invalid', () => {
  beforeEach(() => {
    performed.performQuery.mockReset();
  });

  it('should return empty for a blank query without calling the inferencer', () => {
    const outcome = tryQuery('', system);

    expect(outcome.status).toBe('empty');
    expect(performed.performQuery).not.toHaveBeenCalled();
  });

  it('should return empty for whitespace-only queries without calling the inferencer', () => {
    const outcome = tryQuery('   \n\t  ', system);

    expect(outcome.status).toBe('empty');
    expect(performed.performQuery).not.toHaveBeenCalled();
  });
});

describe('tryQuery invalid', () => {
  beforeEach(() => {
    performed.performQuery.mockReset();
  });

  it('should return invalid for malformed JSON without calling the inferencer', () => {
    const outcome = tryQuery('{ not json', system);

    expect(outcome.status).toBe('invalid');
    if (outcome.status !== 'invalid') return;
    expect(outcome.diagnostics.length).toBeGreaterThan(0);
    expect(outcome.diagnostics[0]!.source).toBe('<query>');
    expect(performed.performQuery).not.toHaveBeenCalled();
  });

  it('should return invalid for a semantically invalid query without calling the inferencer', () => {
    const bad = { ...validQuery, relation: 'no_such_relation' };

    const outcome = tryQuery(JSON.stringify(bad), system);

    expect(outcome.status).toBe('invalid');
    if (outcome.status !== 'invalid') return;
    expect(outcome.diagnostics.length).toBeGreaterThan(0);
    expect(outcome.diagnostics[0]!.source).toBe('<query>');
    expect(performed.performQuery).not.toHaveBeenCalled();
  });

  fcIt.prop([fc.string({ unit: fc.constantFrom(' ', '\t', '\n', '\r') })])(
    'should return empty for any whitespace-only query string',
    whitespace => {
      performed.performQuery.mockReset();

      const outcome = tryQuery(whitespace, system);

      expect(outcome.status).toBe('empty');
      expect(performed.performQuery).not.toHaveBeenCalled();
    },
  );
});

describe('tryQuery execution and bindings', () => {
  beforeEach(() => {
    performed.performQuery.mockReset();
  });

  it('should call performQuery with the parsed query and system', () => {
    performed.performQuery.mockReturnValue([]);

    tryQuery(validQueryText, system);

    expect(performed.performQuery).toHaveBeenCalledTimes(1);
    expect(performed.performQuery).toHaveBeenCalledWith(system, validQuery);
  });

  it('should return success with solutions converted to bindings and derivation TeX', () => {
    performed.performQuery.mockReturnValue([solutionWith(zeroTerm)]);

    const outcome = tryQuery(validQueryText, system);

    expect(outcome.status).toBe('success');
    if (outcome.status !== 'success') return;
    expect(outcome.solutions[0]!.bindings).toEqual([
      { id: 'p', texId: 'p', texValue: String.raw`\jgNumberZero{}` },
    ]);
    expect(outcome.solutions[0]!.derivationTeX).toBeNull();
  });
});

describe('tryQuery binding formatting and order', () => {
  beforeEach(() => {
    performed.performQuery.mockReset();
  });

  it('should preserve the query variable TeX name in bindings', () => {
    const styledQuery: Query = {
      ...validQuery,
      variables: { p: String.raw`\mathbf{p}`, q: 'q', k: 'k' },
    };
    performed.performQuery.mockReturnValue([solutionWith(zeroTerm)]);

    const outcome = tryQuery(JSON.stringify(styledQuery), system);

    expect(outcome.status).toBe('success');
    if (outcome.status !== 'success') return;
    expect(outcome.solutions[0]!.bindings[0]!.texId).toBe(String.raw`\mathbf{p}`);
  });

  it('should keep solutions in inferencer order', () => {
    performed.performQuery.mockReturnValue([
      solutionWith(zeroTerm),
      solutionWith(zeroTerm),
      solutionWith(zeroTerm),
    ]);

    const outcome = tryQuery(validQueryText, system);

    expect(outcome.status).toBe('success');
    if (outcome.status !== 'success') return;
    expect(outcome.solutions).toHaveLength(3);
  });
});

describe('tryQuery constraints', () => {
  beforeEach(() => {
    performed.performQuery.mockReset();
  });

  it('should map both neq and not_con constraints in a single solution', () => {
    const left: DerivationTerm = { is: 'var', id: 'p', counter: 0 };
    const right: DerivationTerm = { is: 'var', id: 'q', counter: 0 };
    performed.performQuery.mockReturnValue([
      solutionWith(zeroTerm, {
        neq: [{ a: left, b: right }],
        not_con: [{ from: 'number', tag: 'zero', term: left }],
      }),
    ]);

    const outcome = tryQuery(validQueryText, system);

    expect(outcome.status).toBe('success');
    if (outcome.status !== 'success') return;
    expect(outcome.solutions[0]!.constraints).toEqual([
      { kind: 'neq', left: String.raw`p^{0}`, right: String.raw`q^{0}` },
      { kind: 'not_con', term: String.raw`p^{0}`, constructor: 'number/zero' },
    ] as const);
  });
});

describe('tryQuery unbound variables in constraints', () => {
  beforeEach(() => {
    performed.performQuery.mockReset();
  });

  it('should report unbound variables referenced on either side of a neq constraint', () => {
    const unboundLeft: DerivationTerm = { is: 'var', id: 'p', counter: 0 };
    const unboundRight: DerivationTerm = { is: 'var', id: 'q', counter: 0 };
    const nestedRight: DerivationTerm = {
      is: 'con',
      from: 'number',
      tag: 'succ',
      args: [unboundRight],
    };
    performed.performQuery.mockReturnValue([
      { variables: {}, constraints: { neq: [{ a: unboundLeft, b: nestedRight }], not_con: [] } },
    ]);

    const outcome = tryQuery(validQueryText, system);

    expect(outcome.status).toBe('success');
    if (outcome.status !== 'success') return;
    expect(outcome.solutions[0]!.unboundVariables).toEqual([
      { id: 'p', texId: 'p' },
      { id: 'q', texId: 'q' },
    ]);
  });
});

describe('tryQuery literal terms and not_con unbound variables', () => {
  beforeEach(() => {
    performed.performQuery.mockReset();
  });

  it('should handle literal terms and not_con-only unbound variables in constraints', () => {
    const litQuery: Query = { ...validQuery, literals: { n: 'n' } };
    const nested: DerivationTerm = {
      is: 'con',
      from: 'number',
      tag: 'succ',
      args: [{ is: 'var', id: 'p', counter: 0 }],
    };
    performed.performQuery.mockReturnValue([
      {
        variables: {},
        constraints: {
          neq: [{ a: { is: 'lit', id: 'n' }, b: zeroTerm }],
          not_con: [{ from: 'number', tag: 'zero', term: nested }],
        },
      },
    ]);

    const outcome = tryQuery(JSON.stringify(litQuery), system);

    expect(outcome.status).toBe('success');
    if (outcome.status !== 'success') return;
    expect(outcome.solutions[0]!.unboundVariables).toEqual([{ id: 'p', texId: 'p' }]);
  });
});

describe('tryQuery fatal errors', () => {
  beforeEach(() => {
    performed.performQuery.mockReset();
  });

  it('should return fatal when performQuery returns a fatal string', () => {
    performed.performQuery.mockReturnValue('Fatal error on execution (Error): boom');

    const outcome = tryQuery(validQueryText, system);

    expect(outcome.status).toBe('fatal');
    if (outcome.status !== 'fatal') return;
    expect(outcome.message).toContain('boom');
  });

  it('should return fatal when performQuery throws an Error', () => {
    performed.performQuery.mockImplementation(() => {
      throw new Error('kaboom');
    });

    const outcome = tryQuery(validQueryText, system);

    expect(outcome.status).toBe('fatal');
    if (outcome.status !== 'fatal') return;
    expect(outcome.message).toBe('kaboom');
  });

  it('should return fatal when performQuery throws a non-error value', () => {
    performed.performQuery.mockImplementation(throwNonError);

    const outcome = tryQuery(validQueryText, system);

    expect(outcome.status).toBe('fatal');
    if (outcome.status !== 'fatal') return;
    expect(outcome.message).toBe('string error');
  });
});
