import { fc, it } from '@fast-check/vitest';
import type { Derivation, DerivationTerm, System } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  commandOf,
  extractDerivationTeX,
  extractDerivationTermTeX,
  type TeXScope,
} from '../lib.ts';
import { gSucc, jyTree, leafDerivation, rJudge, succCon } from './helpers.ts';

fc.configureGlobal({ seed: 2026 });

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
    judge: {
      description: 'Judgement',
      tex_parts: ['J'],
      fixity: 'none',
      arguments: [{ from: 'number', id: 'x', tex: 'x' }],
      rules: [
        {
          rule: { id: 'base', tex: 'Base' },
          variables: {},
          literals: {},
          patterns: { x: { is: 'con', from: 'number', tag: 'zero', args: [] } },
          premises: [],
        },
        {
          rule: { id: 'step', tex: 'Step' },
          variables: { n: String.raw`\nu`, p: String.raw`\rho` },
          literals: {},
          patterns: { x: { is: 'con', from: 'number', tag: 'succ', args: [] } },
          premises: [
            { relation: 'judge', args: [] },
            { relation: 'judge', args: [] },
          ],
        },
      ],
    },
  },
};

const queryScope: TeXScope = {
  variables: { p: String.raw`\pi`, q: String.raw`\theta` },
  literals: {},
};
const emptyScope: TeXScope = { variables: {}, literals: {} };
const literalScope: TeXScope = { variables: {}, literals: { zero: '0' } };
const ruleScope: TeXScope = { variables: { n: String.raw`\nu` }, literals: {} };

const zeroCon: DerivationTerm = { is: 'con', from: 'number', tag: 'zero', args: [] };
const gZero = commandOf('grammar', 'number_zero', []);

const termCases: ReadonlyArray<readonly [string, DerivationTerm, TeXScope, string]> = [
  ['a constructor with its grammar command', succCon(zeroCon), queryScope, gSucc(gZero)],
  [
    'a mapped root variable with counter',
    { is: 'var', id: 'p', counter: 5 },
    queryScope,
    String.raw`\pi^{5}`,
  ],
  [
    'a mapped rule variable with counter',
    { is: 'var', id: 'n', counter: 3 },
    ruleScope,
    String.raw`\nu^{3}`,
  ],
  [
    'an unmapped variable with fallback id',
    { is: 'var', id: 'y', counter: 2 },
    emptyScope,
    String.raw`y^{2}`,
  ],
  ['a mapped literal with its scope value', { is: 'lit', id: 'zero' }, literalScope, '0'],
  ['an unmapped literal with fallback id', { is: 'lit', id: 'one' }, emptyScope, 'one'],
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

    const output = extractDerivationTeX(system, derivation, queryScope);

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

    const output = extractDerivationTeX(system, derivation, queryScope);

    const premiseTeX = jyTree('Base', '', rJudge(gZero));
    expect(output).toBe(
      jyTree('Step', `${premiseTeX}${String.raw` \qquad `}${premiseTeX}`, rJudge(gZero)),
    );
  });
});

describe('extractDerivationTeX nesting and conclusions', () => {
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

    const output = extractDerivationTeX(system, derivation, queryScope);

    const middleTeX = jyTree('Step', jyTree('Base', '', rJudge(gZero)), rJudge(gZero));
    expect(output).toBe(jyTree('Step', middleTeX, rJudge(gZero)));
  });

  it('should render a conclusion using the relation command for its relation', () => {
    const derivation = leafDerivation(succCon(zeroCon));

    const output = extractDerivationTeX(system, derivation, queryScope);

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
        args: [
          { is: 'var', id: 'p', counter: 2 },
          { is: 'var', id: 'q', counter: 1 },
        ],
        premises: [],
      };

      const output = extractDerivationTeX(system, derivation, queryScope);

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

      const output = extractDerivationTeX(system, derivation, queryScope);

      const conclusion = commandOf('relation', 'prim_not_con', [gZero, gSucc(gZero)]);
      expect(output).toBe(jyTree(String.raw`$\!\not\equiv\!$`, '', conclusion));
    },
  );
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
        args: [{ is: 'var', id: 'p', counter: rootCounter }],
        premises: [leafDerivation({ is: 'var', id, counter: premiseCounter })],
      };

      const output = extractDerivationTeX(system, derivation, queryScope);

      expect(output).toBe(
        jyTree(
          'Step',
          jyTree('Base', '', rJudge(`${expectedPremise}^{${premiseCounter}}`)),
          rJudge(String.raw`\pi^{${rootCounter}}`),
        ),
      );
    },
  );

  it('should keep the query literal mapping in nested premise derivations', () => {
    const premise = leafDerivation({ is: 'lit', id: 'zero' });
    const derivation: Derivation = {
      relation: 'judge',
      rule: 'step',
      args: [zeroCon],
      premises: [premise],
    };

    const output = extractDerivationTeX(system, derivation, literalScope);

    expect(output).toBe(jyTree('Step', jyTree('Base', '', rJudge('0')), rJudge(gZero)));
  });
});
