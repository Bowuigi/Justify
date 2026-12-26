import { fc, it } from '@fast-check/vitest';
import type { Fixity, System } from '@justify/core';
import { describe, expect } from 'vitest';

import { commandOf, extractTeX } from '../lib.ts';
import {
  createGeneratedSystem,
  createRelationShowcaseSystem,
  createTwoCategorySystem,
  loadSystem,
} from './helpers.ts';

fc.configureGlobal({ seed: 2026 });

const identifierArbitrary = fc.stringMatching(/^[a-z]{1,6}$/);
const fixityArbitrary: fc.Arbitrary<Fixity> = fc.constantFrom('none', 'prefix', 'infix', 'postfix');

describe('extractTeX output structure', () => {
  it('should emit namespace header comments and system macro definitions', () => {
    const minimalSystem: System = {
      description: 'Minimal system',
      syntax: {},
      relations: {},
    };

    const output = extractTeX(minimalSystem);

    const expected = [
      "% Bindings from namespace 'grammar'",
      "% Bindings from namespace 'relation'",
      String.raw`\newcommand{\jrPrimNeq}[2]{#1 \neq #2}`,
      String.raw`\newcommand{\jrPrimNotCon}[2]{#2 \not\equiv #1}`,
      "% Bindings from namespace 'relationDescription'",
      "% Bindings from namespace 'relationRule'",
      "% Bindings from namespace 'relationRuleset'",
      "% Bindings from namespace 'system'",
      String.raw`\newcommand{\jyDescription}[0]{\text{Minimal system}}`,
      String.raw`\newcommand{\jyInfer}[3]{\dfrac{\begin{array}{l} #2 \end{array}}{ #3 } \, \text{[#1]}}`,
      String.raw`\newcommand{\jyTree}[3]{\dfrac{\begin{array}{c} #2 \end{array}}{ #3 } \, \text{[#1]}}`,
      `${String.raw`\newcommand{\jyGrammar}[0]{`}\n  \\begin{array}{rll}\n    \n  \\end{array}}`,
      '',
    ].join('\n');

    expect(output).toBe(expected);
  });
});

describe('extractTeX grammar formatting', () => {
  it(
    String.raw`should format multiple syntax categories, suggestions, and constructors in \jyGrammar`,
    () => {
      const system = createTwoCategorySystem();

      const output = extractTeX(system);

      const expectedGrammar = [
        String.raw`\newcommand{\jyGrammar}[0]{`,
        String.raw`  \begin{array}{rll}`,
        String.raw`    & & \textbf{Natural number} \\`,
        String.raw`    n , m \mathrel{::=} & \jgNumberZero{} & \text{Zero} \\`,
        String.raw`    \mid & \jgNumberSucc{n} & \text{Successor} \\`,
        String.raw`    \\[-5pt] & & \textbf{Boolean} \\`,
        String.raw`    b \mathrel{::=} & \jgBoolTrue{} & \text{Truth}`,
        String.raw`  \end{array}}`,
      ].join('\n');

      expect(output).toContain(expectedGrammar);
    },
  );
});

describe('extractTeX relations', () => {
  it('should emit relationDescription, relationRule, and relationRuleset commands', () => {
    const system = createRelationShowcaseSystem();

    const output = extractTeX(system);

    const expectedDescription = [
      String.raw`\newcommand{\jrdPair}[0]{`,
      String.raw`        \boxed{`,
      String.raw`          \begin{array}{c}`,
      String.raw`          \jrPair{x}{y}{z} \\`,
      String.raw`          \text{Pair description}`,
      String.raw`          \end{array}`,
      String.raw`        }}`,
    ].join('\n');

    expect(output).toContain(expectedDescription);
    expect(output).toContain(
      String.raw`\newcommand{\jrrPairFirst}[0]{\jyInfer{First}{\jrPrimNeq{X}{\mathsf{k}} \\ \jrPrimNotCon{\jgItemZero{}}{<Ref ghost unbound>}}{\jrPair{X}{\mathsf{k}}{<Ref ghost unbound>}}}`,
    );
    expect(output).toContain(
      String.raw`\newcommand{\jrrsPair}[0]{\jrrPairFirst \allowbreak \qquad \jrrPairSecond}`,
    );
  });

  it('should render built-in prim_neq and prim_not_con premises with built-in commands', () => {
    const system = createRelationShowcaseSystem();

    const output = extractTeX(system);

    expect(output).toContain(String.raw`\newcommand{\jrPrimNeq}[2]{#1 \neq #2}`);
    expect(output).toContain(String.raw`\newcommand{\jrPrimNotCon}[2]{#2 \not\equiv #1}`);
    expect(output).toContain(String.raw`\jrPrimNeq{X}{\mathsf{k}}`);
    expect(output).toContain(String.raw`\jrPrimNotCon{\jgItemZero{}}{<Ref ghost unbound>}`);
  });
});

describe('extractTeX canonical examples', () => {
  it('should preserve every constructor, relation, and rule in the canonical nat example', async () => {
    const system = await loadSystem('examples/nat/system.json');

    const output = extractTeX(system);

    expect(output).toContain(String.raw`\newcommand{\jgNumberZero}[0]{0}`);
    expect(output).toContain(String.raw`\newcommand{\jgNumberSucc}[1]{S #1}`);
    expect(output).toContain(String.raw`\newcommand{\jrEqual}[2]{#1 = #2}`);
    expect(output).toContain(String.raw`\newcommand{\jrAdd}[3]{#1 + #2 = #3}`);
    expect(output).toContain(String.raw`\newcommand{\jrMultiply}[3]{#1 \times #2 = #3}`);
    expect(output).toContain(
      String.raw`\newcommand{\jrrsMultiply}[0]{\jrrMultiplyBase \allowbreak \qquad \jrrMultiplyInd}`,
    );
  });

  it('should preserve every constructor and relation in the canonical stlc-unit example', async () => {
    const system = await loadSystem('examples/stlc-unit/system.json');

    const output = extractTeX(system);

    expect(output).toContain(String.raw`\newcommand{\jgTermVariable}[1]{#1}`);
    expect(output).toContain(String.raw`\newcommand{\jgTermLambda}[3]{\lambda #1 : #2 .\, #3}`);
    expect(output).toContain(String.raw`\newcommand{\jgTermApply}[2]{#1 \; #2}`);
    expect(output).toContain(String.raw`\newcommand{\jgTermStar}[0]{\star}`);
    expect(output).toContain(String.raw`\newcommand{\jgTypeArrow}[2]{#1 \rightarrow #2}`);
    expect(output).toContain(String.raw`\newcommand{\jgContextExtend}[3]{#1 , #2 : #3}`);
    expect(output).toContain(String.raw`\newcommand{\jrdJudge}[0]{`);
    expect(output).toContain(String.raw`\newcommand{\jrrMemberNext}[0]{`);
  });
});

describe('extractTeX properties', () => {
  it.prop([
    fc.uniqueArray(identifierArbitrary, { minLength: 1, maxLength: 3 }),
    fc.uniqueArray(identifierArbitrary, { minLength: 1, maxLength: 3 }),
    fc.uniqueArray(identifierArbitrary, { minLength: 1, maxLength: 3 }),
    fixityArbitrary,
  ])(
    'should never drop any declared grammar constructor, relation, or rule command',
    (categories, relations, ruleIds, fixity) => {
      const system = createGeneratedSystem(categories, relations, ruleIds, fixity);

      const output = extractTeX(system);

      for (const category of categories) {
        expect(output).toContain(`\\newcommand{${commandOf('grammar', `${category}_ctor`)}}`);
      }
      for (const relation of relations) {
        expect(output).toContain(`\\newcommand{${commandOf('relation', relation)}}`);
        expect(output).toContain(`\\newcommand{${commandOf('relationDescription', relation)}}`);
        expect(output).toContain(`\\newcommand{${commandOf('relationRuleset', relation)}}`);
        for (const ruleId of ruleIds) {
          expect(output).toContain(
            `\\newcommand{${commandOf('relationRule', `${relation}_${ruleId}`)}}`,
          );
        }
      }
    },
  );
});
