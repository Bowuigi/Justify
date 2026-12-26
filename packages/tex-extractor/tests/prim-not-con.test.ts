import type { Derivation, DerivationTerm, System, Term } from '@justify/core';
import { describe, expect, it } from 'vitest';

import { commandOf, extractDerivationTeX, extractTeX, type TeXScope } from '../lib.ts';
import { createSingleConstructorSystem, gSucc, jyTree, succCon } from './helpers.ts';

const zeroCon: DerivationTerm = { is: 'con', from: 'number', tag: 'zero', args: [] };
const zeroTerm: Term = { is: 'con', from: 'number', tag: 'zero', args: [] };
const succTag: DerivationTerm = { is: 'con', from: 'number', tag: 'succ', args: [] };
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

function primNotCon(first: DerivationTerm, second: DerivationTerm): Derivation {
  return { relation: 'prim_not_con', rule: 'prim', args: [first, second], premises: [] };
}

function rPrimNotCon(first: string, second: string): string {
  return commandOf('relation', 'prim_not_con', [first, second]);
}

function nestSucc(depth: number): DerivationTerm {
  let term = zeroCon;
  for (let i = 0; i < depth; i++) {
    term = succCon(term);
  }
  return term;
}

describe('extractDerivationTeX for prim_not_con constructor shapes', () => {
  it('should replace a matching constructor argument with a dash in a multi-constructor sort', () => {
    const output = extractDerivationTeX(system, primNotCon(succTag, zeroCon), queryScope);

    expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', rPrimNotCon(gSucc('-'), gZero)));
  });

  it.each([0, 1, 2, 3, 4])(
    'should replace every declared constructor argument with a dash for arity %d',
    arity => {
      const single = createSingleConstructorSystem({
        id: 'op',
        fixity: 'none',
        texParts: ['op'],
        argCount: arity,
      });
      const opTag: DerivationTerm = { is: 'con', from: 'item', tag: 'op', args: [] };

      const output = extractDerivationTeX(single, primNotCon(opTag, zeroCon), queryScope);

      const expectedTag = `\\jgItemOp{${Array.from({ length: arity }, () => '-').join('}{')}}`;
      expect(output).toBe(
        jyTree(String.raw`$\!\not\equiv\!$`, '', rPrimNotCon(expectedTag, gZero)),
      );
    },
  );

  it.each([0, 1, 2, 3, 4])(
    'should render a nested constructor of depth %d on the second argument',
    depth => {
      const output = extractDerivationTeX(system, primNotCon(zeroCon, nestSucc(depth)), queryScope);

      const expectedNested = `${String.raw`\jgNumberSucc{`.repeat(depth)}${gZero}${'}'.repeat(depth)}`;
      expect(output).toBe(
        jyTree(String.raw`$\!\not\equiv\!$`, '', rPrimNotCon(gZero, expectedNested)),
      );
    },
  );
});

describe('extractDerivationTeX for prim_not_con fallbacks and ordering', () => {
  it('should fall back to escaped from/tag when the constructor is not in the syntax', () => {
    const unknown: DerivationTerm = { is: 'con', from: 'my_sort', tag: 'my_tag', args: [] };

    const output = extractDerivationTeX(system, primNotCon(unknown, zeroCon), queryScope);

    expect(output).toBe(
      jyTree(String.raw`$\!\not\equiv\!$`, '', rPrimNotCon(String.raw`my\_sort/my\_tag`, gZero)),
    );
  });

  it('should fall back to rendering the first argument when it is not a constructor', () => {
    const variable: DerivationTerm = { is: 'var', id: 'x', counter: 0 };

    const output = extractDerivationTeX(system, primNotCon(variable, zeroCon), queryScope);

    expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', rPrimNotCon('x^{0}', gZero)));
  });

  it('should preserve a prim_neq premise before a prim_not_con premise', () => {
    const neqLeaf: Derivation = {
      relation: 'prim_neq',
      rule: 'prim',
      args: [zeroCon, zeroCon],
      premises: [],
    };
    const derivation: Derivation = {
      relation: 'judge',
      rule: 'base',
      args: [zeroCon],
      premises: [neqLeaf, primNotCon(zeroCon, succCon(zeroCon))],
    };

    const output = extractDerivationTeX(system, derivation, queryScope);

    const neqIndex = output.indexOf(String.raw`\jrPrimNeq`);
    expect(neqIndex).toBeGreaterThanOrEqual(0);
    expect(neqIndex).toBeLessThan(output.indexOf(String.raw`\jrPrimNotCon`));
  });
});

describe('extractTeX for prim_not_con', () => {
  it('should replace every declared tag argument with a dash in a premise', () => {
    const succTerm: Term = { is: 'con', from: 'number', tag: 'succ', args: [zeroTerm] };
    const systemWithRule: System = {
      ...system,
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

    const output = extractTeX(systemWithRule);

    expect(output).toContain(
      String.raw`\jrPrimNotCon{\jgNumberSucc{-}}{\jgNumberSucc{\jgNumberZero{}}}`,
    );
  });
});
