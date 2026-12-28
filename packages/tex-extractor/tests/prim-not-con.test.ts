import type { Derivation, DerivationTerm, System, Term } from '@justify/core';
import {
  con,
  drvCon,
  drvLit,
  drvVar,
  makeRelation,
  makeRule,
} from '@justify/test-utils/builders.ts';
import { describe, expect, it } from 'vitest';

import { commandOf, extractDerivationTeX, extractTeX, type TeXScope } from '../lib.ts';
import {
  createNumberSystem,
  createSingleConstructorSystem,
  gSucc,
  gZero,
  jyTree,
  succCon,
  zeroCon,
} from './helpers.ts';

const zeroTerm: Term = con('zero', [], 'number');
const succTag: DerivationTerm = drvCon('succ', [], 'number');
const queryScope: TeXScope = {
  variables: { p: 'p', q: 'q' },
  literals: { k: String.raw`\mathsf{k}` },
};
const system: System = createNumberSystem();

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

  it('should replace non-empty constructor arguments with dashes based on grammar arity', () => {
    const succWithArg = drvCon('succ', [succCon(zeroCon)], 'number');

    const output = extractDerivationTeX(system, primNotCon(succWithArg, zeroCon), queryScope);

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
      const opTag: DerivationTerm = drvCon('op', [], 'item');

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
    const unknown: DerivationTerm = drvCon('my_tag', [], 'my_sort');

    const output = extractDerivationTeX(system, primNotCon(unknown, zeroCon), queryScope);

    expect(output).toBe(
      jyTree(String.raw`$\!\not\equiv\!$`, '', rPrimNotCon(String.raw`my\_sort/my\_tag`, gZero)),
    );
  });

  it('should fall back to rendering a variable first argument', () => {
    const variable: DerivationTerm = drvVar('x', 0);

    const output = extractDerivationTeX(system, primNotCon(variable, zeroCon), queryScope);

    expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', rPrimNotCon('x^{0}', gZero)));
  });

  it('should fall back to rendering a literal first argument from scope', () => {
    const output = extractDerivationTeX(system, primNotCon(drvLit('k'), zeroCon), queryScope);

    expect(output).toBe(
      jyTree(String.raw`$\!\not\equiv\!$`, '', rPrimNotCon(String.raw`\mathsf{k}`, gZero)),
    );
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

    const neqTeX = jyTree(
      String.raw`$\!\neq\!$`,
      '',
      commandOf('relation', 'prim_neq', [gZero, gZero]),
    );
    const notConTeX = jyTree(String.raw`$\!\not\equiv\!$`, '', rPrimNotCon(gZero, gSucc(gZero)));
    expect(output).toBe(
      jyTree(
        'base',
        `${neqTeX}${String.raw` \qquad `}${notConTeX}`,
        commandOf('relation', 'judge', [gZero]),
      ),
    );
  });
});

describe('extractTeX for prim_not_con', () => {
  it('should replace every declared tag argument with a dash in a premise', () => {
    const succTerm: Term = con('succ', [zeroTerm], 'number');
    const systemWithRule = createNumberSystem({
      notZero: makeRelation({
        description: 'Not zero',
        tex_parts: ['N'],
        fixity: 'none',
        arguments: [{ from: 'number', id: 'x', tex: 'x' }],
        rules: [
          makeRule({
            rule: { id: 'not_con', tex: 'NotCon' },
            patterns: { x: zeroTerm },
            premises: [
              {
                relation: 'prim_not_con',
                args: [con('succ', [], 'number'), succTerm],
              },
            ],
          }),
        ],
      }),
    });

    const output = extractTeX(systemWithRule);

    expect(output).toDefineTeXCommand(
      String.raw`\jrrNotZeroNotCon`,
      0,
      String.raw`\jyInfer{NotCon}{\jrPrimNotCon{\jgNumberSucc{-}}{\jgNumberSucc{\jgNumberZero{}}}}{\jrNotZero{\jgNumberZero{}}}`,
    );
  });
});
