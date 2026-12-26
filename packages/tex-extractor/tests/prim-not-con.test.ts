import type { Derivation, DerivationTerm, System, Term } from '@justify/core';
import { describe, expect, it } from 'vitest';

import { commandOf, extractDerivationTeX, extractTeX, type TeXScope } from '../lib.ts';

const zeroCon: DerivationTerm = { is: 'con', from: 'number', tag: 'zero', args: [] };
const queryScope: TeXScope = { variables: { p: 'p', q: 'q' }, literals: {} };

const gZero = commandOf('grammar', 'number_zero', []);
const gSucc = (arg: string): string => commandOf('grammar', 'number_succ', [arg]);
const jyTree = (rule: string, premises: string, conclusion: string): string =>
  commandOf('system', 'tree', [rule, premises, conclusion]);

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
  relations: {},
};

const zeroTerm: Term = { is: 'con', from: 'number', tag: 'zero', args: [] };
const succTerm: Term = { is: 'con', from: 'number', tag: 'succ', args: [zeroTerm] };

const systemWithDashedPrimNotConTag: System = {
  description: 'Test System',
  syntax: system.syntax,
  relations: {
    notZero: {
      description: 'Not zero',
      tex_parts: ['N'],
      fixity: 'none',
      arguments: [{ from: 'number', id: 'x', tex: 'x' }],
      rules: [
        {
          rule: { id: 'not-con', tex: 'NotCon' },
          variables: {},
          literals: {},
          patterns: { x: zeroTerm },
          premises: [
            {
              relation: 'prim_not_con',
              args: [{ is: 'con', from: 'number', tag: 'succ', args: [] }, succTerm],
            },
          ],
        },
      ],
    },
  },
};

function succCon(arg: DerivationTerm): DerivationTerm {
  return { is: 'con', from: 'number', tag: 'succ', args: [arg] };
}

describe('extractDerivationTeX for prim_not_con: unknown constructor names', () => {
  it(String.raw`falls back to escaped from/tag when the constructor is not in the syntax`, () => {
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [{ is: 'con', from: 'my_sort', tag: 'my_tag', args: [] }, zeroCon],
      premises: [],
    };
    const conclusion = commandOf('relation', 'prim_not_con', [String.raw`my\_sort/my\_tag`, gZero]);
    expect(extractDerivationTeX(system, derivation, queryScope)).toBe(
      jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion),
    );
  });
});

describe('extractDerivationTeX for prim_not_con: constructor shape', () => {
  it('renders a nullary constructor tag with no arguments', () => {
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [zeroCon, succCon(zeroCon)],
      premises: [],
    };
    const conclusion = commandOf('relation', 'prim_not_con', [gZero, gSucc(gZero)]);
    expect(extractDerivationTeX(system, derivation, queryScope)).toBe(
      jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion),
    );
  });

  it('replaces every declared constructor argument with a dash', () => {
    const succTag: DerivationTerm = { is: 'con', from: 'number', tag: 'succ', args: [] };
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [succTag, zeroCon],
      premises: [],
    };
    const conclusion = commandOf('relation', 'prim_not_con', [gSucc('-'), gZero]);
    expect(extractDerivationTeX(system, derivation, queryScope)).toBe(
      jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion),
    );
  });
});

describe('extractDerivationTeX for prim_not_con: arg0 fallback', () => {
  it('falls back to rendering arg0 when it is not a constructor', () => {
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [{ is: 'var', id: 'x', counter: 0 }, zeroCon],
      premises: [],
    };
    const conclusion = commandOf('relation', 'prim_not_con', ['x^{0}', gZero]);
    expect(extractDerivationTeX(system, derivation, queryScope)).toBe(
      jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion),
    );
  });
});

describe('extractDerivationTeX for prim_not_con: nested-arg constructor on arg1', () => {
  it('renders a nested-arg constructor on arg1', () => {
    const nestedSucc: DerivationTerm = {
      is: 'con',
      from: 'number',
      tag: 'succ',
      args: [succCon(zeroCon)],
    };
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [zeroCon, nestedSucc],
      premises: [],
    };
    const conclusion = commandOf('relation', 'prim_not_con', [gZero, gSucc(gSucc(gZero))]);
    expect(extractDerivationTeX(system, derivation, queryScope)).toBe(
      jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion),
    );
  });
});

describe('extractTeX for prim_not_con', () => {
  it('replaces every declared tag argument with a dash in a premise', () => {
    const output = extractTeX(systemWithDashedPrimNotConTag);
    expect(output).toContain(
      String.raw`\jrPrimNotCon{\jgNumberSucc{-}}{\jgNumberSucc{\jgNumberZero{}}}`,
    );
  });
});

describe('extractDerivationTeX for prim_not_con: ordering', () => {
  it('orders a prim_neq premise before a prim_not_con premise', () => {
    const neqLeaf: Derivation = {
      relation: 'prim_neq',
      rule: 'prim',
      args: [zeroCon, zeroCon],
      premises: [],
    };
    const notConLeaf: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [zeroCon, succCon(zeroCon)],
      premises: [],
    };
    const derivation: Derivation = {
      relation: 'judge',
      rule: 'base',
      args: [zeroCon],
      premises: [neqLeaf, notConLeaf],
    };
    const output = extractDerivationTeX(system, derivation, queryScope);
    expect(output.indexOf(String.raw`\jrPrimNeq`)).toBeGreaterThanOrEqual(0);
    expect(output.indexOf(String.raw`\jrPrimNeq`)).toBeLessThan(
      output.indexOf(String.raw`\jrPrimNotCon`),
    );
  });
});
