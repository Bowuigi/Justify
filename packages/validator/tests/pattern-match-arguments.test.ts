import { fc, it } from '@fast-check/vitest';
import type { System } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  expectedDiagnostic,
  makeRelation,
  makeRule,
  makeValueSystem,
  ref,
  validIdArb,
} from './fixtures.ts';

fc.configureGlobal({ seed: 2026 });

const PAT_PATH = ['system', 'relations', 'check', 'rules', 'base', 'patterns'];
const ARGS_PATH = ['system', 'relations', 'check', 'arguments'];

function makePatternSystem(argIds: Array<string>, patternIds: Array<string>): System {
  return makeValueSystem({
    check: makeRelation({
      arguments: argIds.map(id => ({ from: 'value', id, tex: 'v' })),
      rules: [
        makeRule({
          variables: Object.fromEntries(patternIds.map(id => [id, 'v'])),
          patterns: Object.fromEntries(patternIds.map(id => [id, ref(id)])),
        }),
      ],
    }),
  });
}

describe('pattern-match-arguments matching and misspelled', () => {
  it.prop([fc.uniqueArray(validIdArb, { minLength: 0, maxLength: 5 })])(
    'should accept rules whose patterns exactly match the relation arguments',
    argIds => {
      expect(makePatternSystem(argIds, argIds)).toBeAValidSystem();
    },
  );

  it.prop([fc.uniqueArray(validIdArb, { minLength: 2, maxLength: 2 })])(
    'should report both PMA-M and PMA-E when a pattern name is misspelled',
    ([expected, wrong]) => {
      const system = makePatternSystem([expected!], [wrong!]);
      const hint = [['Expected ', 'pattern: ', { style: 'correct' as const, text: expected! }]];

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'PMA-M',
          ['Missing ', 'pattern: ', { style: 'correct', text: expected! }],
          hint,
          PAT_PATH,
          ARGS_PATH,
        ),
      );
      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'PMA-E',
          ['Extra ', 'pattern: ', { style: 'correct', text: wrong! }],
          hint,
          PAT_PATH,
          ARGS_PATH,
        ),
      );
    },
  );
});

describe('pattern-match-arguments missing patterns', () => {
  it.prop([fc.uniqueArray(validIdArb, { minLength: 2, maxLength: 2 })])(
    'should report PMA-M with singular message when one pattern is missing',
    ([left, right]) => {
      const system = makePatternSystem([left!, right!], [left!]);
      const hint = [
        'Expected ',
        'patterns: ',
        { style: 'correct' as const, text: left! },
        ' or ',
        { style: 'correct' as const, text: right! },
      ];

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'PMA-M',
          ['Missing ', 'pattern: ', { style: 'correct', text: right! }],
          [hint],
          PAT_PATH,
          ARGS_PATH,
        ),
      );
    },
  );

  it.prop([fc.uniqueArray(validIdArb, { minLength: 2, maxLength: 2 })])(
    'should report PMA-M with plural message when multiple patterns are missing',
    ([left, right]) => {
      const system = makePatternSystem([left!, right!], []);
      const message = [
        'Missing ',
        'patterns: ',
        { style: 'correct' as const, text: left! },
        ' or ',
        { style: 'correct' as const, text: right! },
      ];
      const hint = [
        'Expected ',
        'patterns: ',
        { style: 'correct' as const, text: left! },
        ' or ',
        { style: 'correct' as const, text: right! },
      ];

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic('PMA-M', message, [hint], PAT_PATH, ARGS_PATH),
      );
    },
  );
});

describe('pattern-match-arguments extra patterns', () => {
  it.prop([fc.uniqueArray(validIdArb, { minLength: 2, maxLength: 2 })])(
    'should report PMA-E with singular message when one extra pattern is given',
    ([expected, extra]) => {
      const system = makePatternSystem([expected!], [expected!, extra!]);
      const hint = [['Expected ', 'pattern: ', { style: 'correct' as const, text: expected! }]];

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'PMA-E',
          ['Extra ', 'pattern: ', { style: 'correct', text: extra! }],
          hint,
          PAT_PATH,
          ARGS_PATH,
        ),
      );
    },
  );

  it.prop([fc.uniqueArray(validIdArb, { minLength: 4, maxLength: 4 })])(
    'should report PMA-E with plural message and hint when multiple extra patterns are given',
    ([a, b, c, d]) => {
      const system = makePatternSystem([a!, b!], [a!, b!, c!, d!]);
      const message = [
        'Extra ',
        'patterns: ',
        { style: 'correct' as const, text: c! },
        ' or ',
        { style: 'correct' as const, text: d! },
      ];
      const hint = [
        'Expected ',
        'patterns: ',
        { style: 'correct' as const, text: a! },
        ' or ',
        { style: 'correct' as const, text: b! },
      ];

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic('PMA-E', message, [hint], PAT_PATH, ARGS_PATH),
      );
    },
  );
});
