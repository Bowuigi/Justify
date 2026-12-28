import { fc, it } from '@fast-check/vitest';
import type { Derivation, DerivationTerm } from '@justify/core';
import { drvCon, drvLit, drvVar, makeRelation, makeRule } from '@justify/test-utils/builders.ts';
import { describe, expect } from 'vitest';

import {
  commandOf,
  extractDerivationTeX,
  extractDerivationTermTeX,
  type TeXScope,
} from '../lib.ts';
import {
  createNumberSystem,
  defaultQueryScope,
  gSucc,
  gZero,
  jyTree,
  succCon,
  zeroCon,
} from './helpers.ts';

function rJudge(arg: string): string {
  return commandOf('relation', 'judge', [arg]);
}

function leafDerivation(arg: DerivationTerm, rule = 'base'): Derivation {
  return { relation: 'judge', rule, args: [arg], premises: [] };
}

const system = createNumberSystem({
  judge: makeRelation({
    description: 'Judgement',
    tex_parts: ['J'],
    fixity: 'none',
    arguments: [{ from: 'number', id: 'x', tex: 'x' }],
    rules: [
      makeRule({
        rule: { id: 'base', tex: 'Base' },
        patterns: { x: { is: 'con', from: 'number', tag: 'zero', args: [] } },
      }),
      makeRule({
        rule: { id: 'step', tex: 'Step' },
        variables: { n: String.raw`\nu`, p: String.raw`\rho` },
        literals: { zero: String.raw`\mathbf{0}` },
        patterns: { x: { is: 'con', from: 'number', tag: 'succ', args: [] } },
        premises: [
          { relation: 'judge', args: [] },
          { relation: 'judge', args: [] },
        ],
      }),
    ],
  }),
});

const emptyScope: TeXScope = { variables: {}, literals: {} };
const literalScope: TeXScope = { variables: {}, literals: { zero: '0', one: '1' } };
const ruleScope: TeXScope = { variables: { n: String.raw`\nu` }, literals: {} };

const termCases: ReadonlyArray<readonly [string, DerivationTerm, TeXScope, string]> = [
  ['a constructor with its grammar command', succCon(zeroCon), defaultQueryScope, gSucc(gZero)],
  ['a mapped root variable with counter', drvVar('p', 5), defaultQueryScope, String.raw`\pi^{5}`],
  ['a mapped rule variable with counter', drvVar('n', 3), ruleScope, String.raw`\nu^{3}`],
  ['an unmapped variable with fallback id', drvVar('y', 2), emptyScope, String.raw`y^{2}`],
  ['a mapped literal with its scope value', drvLit('zero'), literalScope, '0'],
  ['an unmapped literal with fallback id', drvLit('one'), emptyScope, 'one'],
];

describe('extractDerivationTermTeX', () => {
  it.each(termCases)('should render %s', (_label, term, scope, expected) => {
    const output = extractDerivationTermTeX(term, scope);

    expect(output).toBe(expected);
  });
});

describe('extractDerivationTeX structure', () => {
  it('should use an empty premise argument and the rule tex for a leaf node', () => {
    const derivation = leafDerivation(zeroCon);

    const output = extractDerivationTeX(system, derivation, defaultQueryScope);

    expect(output).toBe(jyTree('Base', '', rJudge(gZero)));
  });

  it('should separate immediate premises side by side in a multi-premise tree', () => {
    const premise = leafDerivation(zeroCon);
    const derivation: Derivation = {
      relation: 'judge',
      rule: 'step',
      args: [zeroCon],
      premises: [premise, premise],
    };

    const output = extractDerivationTeX(system, derivation, defaultQueryScope);

    const premiseTeX = jyTree('Base', '', rJudge(gZero));
    expect(output).toBe(
      jyTree('Step', `${premiseTeX}${String.raw` \qquad `}${premiseTeX}`, rJudge(gZero)),
    );
  });

  it('should place nested premise trees inside their parent premise argument', () => {
    const inner = leafDerivation(zeroCon);
    const middle: Derivation = {
      relation: 'judge',
      rule: 'step',
      args: [zeroCon],
      premises: [inner],
    };
    const derivation: Derivation = {
      relation: 'judge',
      rule: 'step',
      args: [zeroCon],
      premises: [middle],
    };

    const output = extractDerivationTeX(system, derivation, defaultQueryScope);

    const middleTeX = jyTree('Step', jyTree('Base', '', rJudge(gZero)), rJudge(gZero));
    expect(output).toBe(jyTree('Step', middleTeX, rJudge(gZero)));
  });

  it('should render a conclusion using the relation command for its relation', () => {
    const derivation = leafDerivation(succCon(zeroCon));

    const output = extractDerivationTeX(system, derivation, defaultQueryScope);

    expect(output).toBe(jyTree('Base', '', rJudge(gSucc(gZero))));
  });
});

describe('extractDerivationTeX built-in relations', () => {
  it(
    String.raw`should render a prim_neq leaf with the \neq rule label and resolved arguments`,
    () => {
      const derivation: Derivation = {
        relation: 'prim_neq',
        rule: 'prim',
        args: [drvVar('p', 2), drvVar('q', 1)],
        premises: [],
      };

      const output = extractDerivationTeX(system, derivation, defaultQueryScope);

      const conclusion = commandOf('relation', 'prim_neq', [
        String.raw`\pi^{2}`,
        String.raw`\theta^{1}`,
      ]);
      expect(output).toBe(jyTree(String.raw`$\!\neq\!$`, '', conclusion));
    },
  );

  it(
    String.raw`should render a prim_not_con leaf with the \not\equiv rule label and constructor shape`,
    () => {
      const derivation: Derivation = {
        relation: 'prim_not_con',
        rule: 'prim',
        args: [zeroCon, succCon(zeroCon)],
        premises: [],
      };

      const output = extractDerivationTeX(system, derivation, defaultQueryScope);

      const conclusion = commandOf('relation', 'prim_not_con', [gZero, gSucc(gZero)]);
      expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion));
    },
  );
});

describe('extractDerivationTeX unknown fallbacks', () => {
  it('should fall back to the rule id and preserve root scope for an unknown relation', () => {
    const derivation: Derivation = {
      relation: 'missing_rel',
      rule: 'custom_rule',
      args: [drvVar('p', 1)],
      premises: [leafDerivation(drvVar('p', 2))],
    };

    const output = extractDerivationTeX(system, derivation, defaultQueryScope);

    expect(output).toBe(
      jyTree(
        'custom_rule',
        jyTree('Base', '', rJudge(String.raw`\pi^{2}`)),
        commandOf('relation', 'missing_rel', [String.raw`\pi^{1}`]),
      ),
    );
  });

  it('should fall back to the rule id and preserve root scope for an unknown rule', () => {
    const derivation: Derivation = {
      relation: 'judge',
      rule: 'missing_rule',
      args: [drvVar('p', 0)],
      premises: [leafDerivation(drvVar('p', 1))],
    };

    const output = extractDerivationTeX(system, derivation, defaultQueryScope);

    expect(output).toBe(
      jyTree(
        'missing_rule',
        jyTree('Base', '', rJudge(String.raw`\pi^{1}`)),
        rJudge(String.raw`\pi^{0}`),
      ),
    );
  });
});

describe('extractDerivationTeX scopes and literals', () => {
  it.prop([
    fc.constantFrom(['n', String.raw`\nu`], ['q', String.raw`\theta`], ['p', String.raw`\rho`]),
    fc.nat(),
    fc.nat(),
  ])(
    'should resolve premise variables from rule overrides over root scope',
    ([id, expectedPremise], rootCounter, premiseCounter) => {
      const derivation: Derivation = {
        relation: 'judge',
        rule: 'step',
        args: [drvVar('p', rootCounter)],
        premises: [leafDerivation(drvVar(id, premiseCounter))],
      };

      const output = extractDerivationTeX(system, derivation, defaultQueryScope);

      expect(output).toBe(
        jyTree(
          'Step',
          jyTree('Base', '', rJudge(`${expectedPremise}^{${premiseCounter}}`)),
          rJudge(String.raw`\pi^{${rootCounter}}`),
        ),
      );
    },
  );

  it('should override root literal mappings with rule literals for nested premises', () => {
    const premise = leafDerivation(drvLit('zero'));
    const derivation: Derivation = {
      relation: 'judge',
      rule: 'step',
      args: [drvLit('zero')],
      premises: [premise],
    };

    const output = extractDerivationTeX(system, derivation, literalScope);

    expect(output).toBe(
      jyTree('Step', jyTree('Base', '', rJudge(String.raw`\mathbf{0}`)), rJudge('0')),
    );
  });

  it('should keep un-overridden query literal mappings in nested premise derivations', () => {
    const premise = leafDerivation(drvLit('one'));
    const derivation: Derivation = {
      relation: 'judge',
      rule: 'step',
      args: [zeroCon],
      premises: [premise],
    };

    const output = extractDerivationTeX(system, derivation, literalScope);

    expect(output).toBe(jyTree('Step', jyTree('Base', '', rJudge('1')), rJudge(gZero)));
  });

  it('should handle a constructor with nested arguments in conclusion', () => {
    const nested = drvCon('succ', [succCon(zeroCon)], 'number');

    const output = extractDerivationTeX(system, leafDerivation(nested), defaultQueryScope);

    expect(output).toBe(jyTree('Base', '', rJudge(gSucc(gSucc(gZero)))));
  });
});
