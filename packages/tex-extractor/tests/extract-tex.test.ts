import { fc, it as fcIt } from '@fast-check/vitest';
import type { Fixity, System } from '@justify/core';
import { con, makeRelation, makeRule, makeSystem, ref } from '@justify/test-utils/builders.ts';
import { loadSystemJson, loadTextFile } from '@justify/test-utils/examples.ts';
import { describe, expect, it } from 'vitest';

import { commandOf, extractTeX } from '../lib.ts';

const identifierArbitrary = fc.stringMatching(/^[a-z]{1,6}$/);
const fixityArbitrary: fc.Arbitrary<Fixity> = fc.constantFrom('none', 'prefix', 'infix', 'postfix');

function hasBalancedBraces(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth < 0) {
        return false;
      }
    }
  }
  return depth === 0;
}

function createTwoCategorySystem(): System {
  return makeSystem({
    description: 'Two categories',
    syntax: {
      number: {
        description: 'Natural number',
        suggestions: ['n', 'm'],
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
      bool: {
        description: 'Boolean',
        suggestions: ['b'],
        grammar: [
          { id: 'true', description: 'Truth', tex_parts: ['T'], fixity: 'none', arguments: [] },
        ],
      },
    },
  });
}

function createRelationShowcaseSystem(): System {
  const zero = con('zero', [], 'item');
  const refA = ref('a');
  const refK = ref('k');
  const refGhost = ref('ghost');
  const arg = (id: string): { from: string; id: string; tex: string } => ({
    from: 'item',
    id,
    tex: id,
  });
  return makeSystem({
    description: 'Relation showcase',
    syntax: {
      item: {
        description: 'Item',
        suggestions: ['x'],
        grammar: [
          { id: 'zero', description: 'Zero', tex_parts: ['0'], fixity: 'none', arguments: [] },
        ],
      },
    },
    relations: {
      pair: makeRelation({
        description: 'Pair description',
        tex_parts: [',', ':'],
        fixity: 'infix',
        arguments: [arg('x'), arg('y'), arg('z')],
        rules: [
          makeRule({
            rule: { id: 'first', tex: 'First' },
            variables: { a: 'X' },
            literals: { k: String.raw`\mathsf{k}` },
            patterns: { x: refA, y: refK, z: refGhost },
            premises: [
              { relation: 'prim_neq', args: [refA, refK] },
              { relation: 'prim_not_con', args: [zero, refGhost] },
            ],
          }),
          makeRule({
            rule: { id: 'second', tex: 'Second' },
            patterns: { x: zero, y: zero, z: zero },
          }),
        ],
      }),
    },
  });
}

function grammarArityFor(fixity: Fixity): number {
  if (fixity === 'none') return 0;
  if (fixity === 'infix') return 2;
  return 1;
}

function createGeneratedSystem(
  categories: Array<string>,
  relations: Array<string>,
  ruleIds: Array<string>,
  fixity: Fixity,
): System {
  const argCount = grammarArityFor(fixity);
  const syntaxArgs = (category: string): Array<{ from: string; id: string; tex: string }> =>
    Array.from({ length: argCount }, (_, index) => ({
      from: category,
      id: `a${index}`,
      tex: `a_${index}`,
    }));
  const [defaultCategory] = categories;
  return makeSystem({
    description: 'Generated',
    syntax: Object.fromEntries(
      categories.map(category => [
        category,
        {
          description: category,
          suggestions: [category],
          grammar: [
            {
              id: 'ctor',
              description: 'ctor',
              tex_parts: ['c'],
              fixity,
              arguments: fixity === 'none' ? [] : syntaxArgs(category),
            },
          ],
        },
      ]),
    ),
    relations: Object.fromEntries(
      relations.map(relation => [
        relation,
        makeRelation({
          description: relation,
          tex_parts: ['r'],
          fixity: 'none',
          arguments: [],
          rules: ruleIds.map(ruleId =>
            makeRule({
              rule: { id: ruleId, tex: ruleId },
              variables: defaultCategory === undefined ? {} : { x: 'x' },
            }),
          ),
        }),
      ]),
    ),
  });
}

describe('extractTeX output structure', () => {
  it('should emit namespace header comments and system macro definitions', () => {
    const output = extractTeX(makeSystem({ description: 'Minimal system' }));

    expect(output).toMatchInlineSnapshot(`
      "% Bindings from namespace 'grammar'
      % Bindings from namespace 'relation'
      \\newcommand{\\jrPrimNeq}[2]{#1 \\neq #2}
      \\newcommand{\\jrPrimNotCon}[2]{#2 \\not\\equiv #1}
      % Bindings from namespace 'relationDescription'
      % Bindings from namespace 'relationRule'
      % Bindings from namespace 'relationRuleset'
      % Bindings from namespace 'system'
      \\newcommand{\\jyDescription}[0]{\\text{Minimal system}}
      \\newcommand{\\jyInfer}[3]{\\dfrac{\\begin{array}{l} #2 \\end{array}}{ #3 } \\, \\text{[#1]}}
      \\newcommand{\\jyTree}[3]{\\dfrac{\\begin{array}{c} #2 \\end{array}}{ #3 } \\, \\text{[#1]}}
      \\newcommand{\\jyGrammar}[0]{
        \\begin{array}{rll}
          
        \\end{array}}
      "
    `);
  });

  it(
    String.raw`should format multiple syntax categories, suggestions, and constructors in \jyGrammar`,
    () => {
      const output = extractTeX(createTwoCategorySystem());

      expect(output).toDefineTeXCommand(
        String.raw`\jyGrammar`,
        0,
        [
          '',
          String.raw`  \begin{array}{rll}`,
          String.raw`    & & \textbf{Natural number} \\`,
          String.raw`    n , m \mathrel{::=} & \jgNumberZero{} & \text{Zero} \\`,
          String.raw`    \mid & \jgNumberSucc{n} & \text{Successor} \\`,
          String.raw`    \\[-5pt] & & \textbf{Boolean} \\`,
          String.raw`    b \mathrel{::=} & \jgBoolTrue{} & \text{Truth}`,
          String.raw`  \end{array}`,
        ].join('\n'),
      );
    },
  );
});

describe('extractTeX relations', () => {
  it('should emit relationDescription command', () => {
    const output = extractTeX(createRelationShowcaseSystem());

    expect(output).toDefineTeXCommand(
      String.raw`\jrdPair`,
      0,
      [
        '',
        String.raw`        \boxed{`,
        String.raw`          \begin{array}{c}`,
        String.raw`          \jrPair{x}{y}{z} \\`,
        String.raw`          \text{Pair description}`,
        String.raw`          \end{array}`,
        String.raw`        }`,
      ].join('\n'),
    );
  });

  it('should emit relationRule command with built-in prim_neq and prim_not_con premises', () => {
    const output = extractTeX(createRelationShowcaseSystem());

    expect(output).toDefineTeXCommand(
      String.raw`\jrrPairFirst`,
      0,
      String.raw`\jyInfer{First}{\jrPrimNeq{X}{\mathsf{k}} \\ \jrPrimNotCon{\jgItemZero{}}{<Ref ghost unbound>}}{\jrPair{X}{\mathsf{k}}{<Ref ghost unbound>}}`,
    );
  });

  it('should emit relationRuleset command joining all rules', () => {
    const output = extractTeX(createRelationShowcaseSystem());

    expect(output).toDefineTeXCommand(
      String.raw`\jrrsPair`,
      0,
      String.raw`\jrrPairFirst \allowbreak \qquad \jrrPairSecond`,
    );
  });
});

describe('extractTeX canonical examples', () => {
  it.for(['nat', 'stlc-unit', 'base-system'] as const)(
    'should match the golden system.sty for %s',
    name => {
      const system = loadSystemJson(name);
      // The golden file is produced via the CLI (`to-tex`), which appends one extra trailing newline.
      const expected = loadTextFile(name, 'system.sty');

      const output = extractTeX(system);

      expect(`${output}\n`).toBe(expected);
    },
  );
});

describe('extractTeX properties', () => {
  fcIt.prop([
    fc.uniqueArray(identifierArbitrary, { minLength: 1, size: '-1' }),
    fc.uniqueArray(identifierArbitrary, { minLength: 1, size: '-1' }),
    fc.uniqueArray(identifierArbitrary, { minLength: 1, size: '-1' }),
    fixityArbitrary,
  ])(
    'should define every grammar, relation, and rule command with balanced braces and exact arity',
    (categories, relations, ruleIds, fixity) => {
      const system = createGeneratedSystem(categories, relations, ruleIds, fixity);
      const expectedGrammarArity = grammarArityFor(fixity);

      const output = extractTeX(system);

      expect(hasBalancedBraces(output)).toBe(true);
      for (const category of categories) {
        expect(output).toDefineTeXCommand(
          commandOf('grammar', `${category}_ctor`),
          expectedGrammarArity,
        );
      }
      for (const relation of relations) {
        expect(output).toDefineTeXCommand(commandOf('relation', relation), 0);
        expect(output).toDefineTeXCommand(commandOf('relationDescription', relation), 0);
        expect(output).toDefineTeXCommand(commandOf('relationRuleset', relation), 0);
        for (const ruleId of ruleIds) {
          expect(output).toDefineTeXCommand(commandOf('relationRule', `${relation}_${ruleId}`), 0);
        }
      }
    },
  );
});
