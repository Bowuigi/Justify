import type { Derivation, DerivationTerm, System, Term } from '@justify/core';
import { describe, expect, it } from 'vitest';

import { commandOf, extractDerivationTeX, extractTeX, type TeXScope } from '../lib.ts';
import { gSucc, jyTree, succCon } from './helpers.ts';

const zeroCon: DerivationTerm = { is: 'con', from: 'number', tag: 'zero', args: [] };
const zeroTerm: Term = { is: 'con', from: 'number', tag: 'zero', args: [] };
const succTerm: Term = { is: 'con', from: 'number', tag: 'succ', args: [zeroTerm] };
const queryScope: TeXScope = { variables: { p: 'p', q: 'q' }, literals: {} };
const gZero = commandOf('grammar', 'number_zero', []);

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

describe('extractDerivationTeX for prim_not_con constructor shapes', () => {
  it('should render a nullary constructor tag with no arguments', () => {
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [zeroCon, succCon(zeroCon)],
      premises: [],
    };

    const output = extractDerivationTeX(system, derivation, queryScope);

    const conclusion = commandOf('relation', 'prim_not_con', [gZero, gSucc(gZero)]);
    expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion));
  });

  it('should replace every declared constructor argument with a dash', () => {
    const succTag: DerivationTerm = { is: 'con', from: 'number', tag: 'succ', args: [] };
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [succTag, zeroCon],
      premises: [],
    };

    const output = extractDerivationTeX(system, derivation, queryScope);

    const conclusion = commandOf('relation', 'prim_not_con', [gSucc('-'), gZero]);
    expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion));
  });

  it('should render a nested-arg constructor on the second argument', () => {
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [zeroCon, succCon(succCon(zeroCon))],
      premises: [],
    };

    const output = extractDerivationTeX(system, derivation, queryScope);

    const conclusion = commandOf('relation', 'prim_not_con', [gZero, gSucc(gSucc(gZero))]);
    expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion));
  });
});

describe('extractDerivationTeX for prim_not_con fallbacks and ordering', () => {
  it('should fall back to escaped from/tag when the constructor is not in the syntax', () => {
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [{ is: 'con', from: 'my_sort', tag: 'my_tag', args: [] }, zeroCon],
      premises: [],
    };

    const output = extractDerivationTeX(system, derivation, queryScope);

    const conclusion = commandOf('relation', 'prim_not_con', [String.raw`my\_sort/my\_tag`, gZero]);
    expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion));
  });

  it('should fall back to rendering the first argument when it is not a constructor', () => {
    const derivation: Derivation = {
      relation: 'prim_not_con',
      rule: 'prim',
      args: [{ is: 'var', id: 'x', counter: 0 }, zeroCon],
      premises: [],
    };

    const output = extractDerivationTeX(system, derivation, queryScope);

    const conclusion = commandOf('relation', 'prim_not_con', ['x^{0}', gZero]);
    expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion));
  });
});

describe('extractDerivationTeX for prim_not_con ordering', () => {
  it('should preserve a prim_neq premise before a prim_not_con premise', () => {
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

    const neqIndex = output.indexOf(String.raw`\jrPrimNeq`);
    expect(neqIndex).toBeGreaterThanOrEqual(0);
    expect(neqIndex).toBeLessThan(output.indexOf(String.raw`\jrPrimNotCon`));
  });
});

describe('extractTeX for prim_not_con', () => {
  it('should replace every declared tag argument with a dash in a premise', () => {
    const output = extractTeX(systemWithDashedPrimNotConTag);

    expect(output).toContain(
      String.raw`\jrPrimNotCon{\jgNumberSucc{-}}{\jgNumberSucc{\jgNumberZero{}}}`,
    );
  });
});
