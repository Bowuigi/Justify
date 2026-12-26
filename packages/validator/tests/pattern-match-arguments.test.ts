import { describe, expect, it } from 'vitest';

import {
  expectedDiagnostic,
  makePairRelation,
  makeRelation,
  makeRule,
  makeValueSystem,
  ref,
} from './fixtures.ts';

const PAIR_HINT = [
  'Expected ',
  'patterns: ',
  { style: 'correct' as const, text: 'left' },
  ' or ',
  { style: 'correct' as const, text: 'right' },
];

describe('pattern-match-arguments matching and misspelled', () => {
  it('should accept rules whose patterns exactly match the relation arguments', () => {
    const system = makeValueSystem({ pair: makePairRelation() });

    expect(system).toBeAValidSystem();
  });

  it('should report both PMA-M and PMA-E when a pattern name is misspelled', () => {
    const system = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ patterns: { wrong: ref('item') } })] }),
    });
    const path = ['system', 'relations', 'check', 'rules', 'base', 'patterns'];
    const truth = ['system', 'relations', 'check', 'arguments'];
    const hint = [['Expected ', 'pattern: ', { style: 'correct' as const, text: 'item' }]];

    expect(system).toBeASystemReturningValidationErrors(
      expectedDiagnostic(
        'PMA-M',
        ['Missing ', 'pattern: ', { style: 'correct', text: 'item' }],
        hint,
        path,
        truth,
      ),
    );
    expect(system).toBeASystemReturningValidationErrors(
      expectedDiagnostic(
        'PMA-E',
        ['Extra ', 'pattern: ', { style: 'correct', text: 'wrong' }],
        hint,
        path,
        truth,
      ),
    );
  });
});

describe('pattern-match-arguments missing patterns', () => {
  it('should report PMA-M with singular message for one missing pattern', () => {
    const system = makeValueSystem({
      pair: makePairRelation({
        rules: [makeRule({ variables: { left: 'l' }, patterns: { left: ref('left') } })],
      }),
    });

    expect(system).toBeASystemReturningValidationErrors(
      expectedDiagnostic(
        'PMA-M',
        ['Missing ', 'pattern: ', { style: 'correct', text: 'right' }],
        [PAIR_HINT],
        ['system', 'relations', 'pair', 'rules', 'base', 'patterns'],
        ['system', 'relations', 'pair', 'arguments'],
      ),
    );
  });

  it('should report PMA-M with plural message when multiple patterns are missing', () => {
    const system = makeValueSystem({
      pair: makePairRelation({ rules: [makeRule({ variables: {}, patterns: {} })] }),
    });
    const message = [
      'Missing ',
      'patterns: ',
      { style: 'correct' as const, text: 'left' },
      ' or ',
      { style: 'correct' as const, text: 'right' },
    ];

    expect(system).toBeASystemReturningValidationErrors(
      expectedDiagnostic(
        'PMA-M',
        message,
        [PAIR_HINT],
        ['system', 'relations', 'pair', 'rules', 'base', 'patterns'],
        ['system', 'relations', 'pair', 'arguments'],
      ),
    );
  });
});

describe('pattern-match-arguments single extra pattern', () => {
  it('should report PMA-E with singular message for one extra pattern', () => {
    const system = makeValueSystem({
      check: makeRelation({
        rules: [
          makeRule({
            variables: { item: 'v', extra: 'e' },
            patterns: { item: ref('item'), extra: ref('extra') },
          }),
        ],
      }),
    });
    const diag = expectedDiagnostic(
      'PMA-E',
      ['Extra ', 'pattern: ', { style: 'correct', text: 'extra' }],
      [['Expected ', 'pattern: ', { style: 'correct', text: 'item' }]],
      ['system', 'relations', 'check', 'rules', 'base', 'patterns'],
      ['system', 'relations', 'check', 'arguments'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });
});

describe('pattern-match-arguments multiple extra patterns', () => {
  it('should report PMA-E with plural message and hint when multiple extra patterns are given', () => {
    const system = makeValueSystem({
      pair: makePairRelation({
        rules: [
          makeRule({
            variables: { left: 'l', right: 'r', extra_a: 'a', extra_b: 'b' },
            patterns: {
              left: ref('left'),
              right: ref('right'),
              extra_a: ref('extra_a'),
              extra_b: ref('extra_b'),
            },
          }),
        ],
      }),
    });
    const message = [
      'Extra ',
      'patterns: ',
      { style: 'correct' as const, text: 'extra_a' },
      ' or ',
      { style: 'correct' as const, text: 'extra_b' },
    ];
    const diag = expectedDiagnostic(
      'PMA-E',
      message,
      [PAIR_HINT],
      ['system', 'relations', 'pair', 'rules', 'base', 'patterns'],
      ['system', 'relations', 'pair', 'arguments'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });
});
