import { fc, it } from '@fast-check/vitest';
import type { System, Term } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  con,
  expectedDiagnostic,
  makePairRelation,
  makeQuery,
  makeRelation,
  makeRule,
  makeSystemWithPremises,
  makeValueSystem,
  ref,
  zeroTerm,
} from './fixtures.ts';

fc.configureGlobal({ seed: 2026 });

function makeAritySystem(expectedCount: number, actualCount: number): System {
  const expectedArgs = Array.from({ length: expectedCount }, (_, idx) => ({
    from: 'value',
    id: `arg${idx}`,
    tex: `a_${idx}`,
  }));
  const actualArgs: Array<Term> = Array.from({ length: actualCount }, () => zeroTerm);
  return makeValueSystem({
    arity: makeRelation({
      arguments: expectedArgs,
      rules: [
        makeRule({
          variables: {},
          patterns: Object.fromEntries(expectedArgs.map(arg => [arg.id, zeroTerm])),
          premises: [{ relation: 'arity', args: actualArgs }],
        }),
      ],
    }),
  });
}

describe('correct-argument-count valid inputs', () => {
  it('should accept constructors, premises, and queries with matching arity', () => {
    const system = makeValueSystem({
      pair: makePairRelation({
        rules: [
          makeRule({
            variables: { left: 'l', right: 'r' },
            patterns: { left: con('value', 'succ', [zeroTerm]), right: ref('right') },
            premises: [{ relation: 'pair', args: [zeroTerm, ref('right')] }],
          }),
        ],
      }),
    });
    const query = makeQuery({
      relation: 'prim_neq',
      args: [zeroTerm, con('value', 'succ', [zeroTerm])],
    });

    expect(system).toBeAValidSystem();
    expect(system).toHaveAValidQuery(query);
  });
});

describe('correct-argument-count constructor errors', () => {
  it('should report CAC-M for a constructor with missing arguments', () => {
    const system = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ patterns: { item: con('value', 'succ') } })] }),
    });
    const diag = expectedDiagnostic(
      'CAC-M',
      ['Missing arguments in relation call'],
      [['Expected ', 'argument: ', { style: 'correct', text: 'pred' }]],
      ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
      ['system', 'syntax', 'value', 'succ', 'arguments'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });

  it('should report CAC-E for a nullary constructor with extra arguments', () => {
    const system = makeValueSystem({
      check: makeRelation({
        rules: [makeRule({ patterns: { item: con('value', 'zero', [zeroTerm]) } })],
      }),
    });
    const diag = expectedDiagnostic(
      'CAC-E',
      ['Extra ', 'arguments: <empty>'],
      [['Expected ', 'arguments: <empty>']],
      ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
      ['system', 'syntax', 'value', 'zero', 'arguments'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });
});

describe('correct-argument-count unary constructor extra args', () => {
  it('should report CAC-E for a unary constructor with extra arguments', () => {
    const system = makeValueSystem({
      check: makeRelation({
        rules: [makeRule({ patterns: { item: con('value', 'succ', [zeroTerm, zeroTerm]) } })],
      }),
    });
    const diag = expectedDiagnostic(
      'CAC-E',
      ['Extra ', 'argument: ', { style: 'correct', text: 'pred' }],
      [['Expected ', 'argument: ', { style: 'correct', text: 'pred' }]],
      ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
      ['system', 'syntax', 'value', 'succ', 'arguments'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });
});

describe('correct-argument-count premise errors', () => {
  it('should report CAC-M for a user-defined relation premise with missing arguments', () => {
    const system = makeValueSystem({
      pair: makePairRelation({
        rules: [
          makeRule({
            variables: { left: 'l', right: 'r' },
            patterns: { left: ref('left'), right: ref('right') },
            premises: [{ relation: 'pair', args: [ref('left')] }],
          }),
        ],
      }),
    });
    const expected = [
      'Expected ',
      'arguments: ',
      { style: 'correct' as const, text: 'left' },
      ' or ',
      { style: 'correct' as const, text: 'right' },
    ];
    const diag = expectedDiagnostic(
      'CAC-M',
      ['Missing arguments in relation call'],
      [expected],
      ['system', 'relations', 'pair', 'rules', 'base', 'premises', 0],
      ['system', 'relations', 'pair', 'arguments'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });

  it('should report CAC-E for a user-defined relation premise with extra arguments', () => {
    const system = makeSystemWithPremises([{ relation: 'check', args: [zeroTerm, zeroTerm] }]);
    const diag = expectedDiagnostic(
      'CAC-E',
      ['Extra ', 'argument: ', { style: 'correct', text: 'item' }],
      [['Expected ', 'argument: ', { style: 'correct', text: 'item' }]],
      ['system', 'relations', 'check', 'rules', 'base', 'premises', 0],
      ['system', 'relations', 'check', 'arguments'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });
});

describe('correct-argument-count primitive tag and skips', () => {
  it('should report CAC-T without a conflicts location for a non-nullary primitive tag', () => {
    const system = makeSystemWithPremises([
      { relation: 'prim_not_con', args: [con('value', 'succ', [zeroTerm]), ref('item')] },
    ]);
    const diag = expectedDiagnostic(
      'CAC-T',
      ['The tag argument must be a nullary constructor'],
      [],
      ['system', 'relations', 'check', 'rules', 'base', 'premises', 0, 'arguments', 0],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });

  it('should skip CAC errors when constructor syntax category or tag is undefined', () => {
    const missingCat = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ patterns: { item: con('unknown', 'zero') } })] }),
    });
    const missingTag = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ patterns: { item: con('value', 'unknown') } })] }),
    });

    expect(missingCat).not.toBeASystemReturningValidationErrors({ code: 'CAC-M' });
    expect(missingCat).not.toBeASystemReturningValidationErrors({ code: 'CAC-E' });
    expect(missingTag).not.toBeASystemReturningValidationErrors({ code: 'CAC-M' });
    expect(missingTag).not.toBeASystemReturningValidationErrors({ code: 'CAC-E' });
  });

  it('should skip CAC errors when the premise relation is undefined', () => {
    const system = makeSystemWithPremises([{ relation: 'unknown', args: [zeroTerm] }]);

    expect(system).not.toBeASystemReturningValidationErrors({ code: 'CAC-M' });
    expect(system).not.toBeASystemReturningValidationErrors({ code: 'CAC-E' });
  });
});

describe('correct-argument-count properties', () => {
  it.prop([fc.integer({ min: 0, max: 5 }), fc.integer({ min: 1, max: 5 })])(
    'should flag CAC-M when actual arguments are fewer than expected',
    (actualCount, delta) => {
      const system = makeAritySystem(actualCount + delta, actualCount);

      expect(system).toBeASystemReturningValidationErrors({ code: 'CAC-M' });
    },
  );

  it.prop([fc.integer({ min: 0, max: 5 }), fc.integer({ min: 1, max: 5 })])(
    'should flag CAC-E when actual arguments exceed expected',
    (expectedCount, delta) => {
      const system = makeAritySystem(expectedCount, expectedCount + delta);

      expect(system).toBeASystemReturningValidationErrors({ code: 'CAC-E' });
    },
  );

  it.prop([fc.integer({ min: 0, max: 5 })])(
    'should accept any premise whose argument count matches the relation arity',
    count => {
      const system = makeAritySystem(count, count);

      expect(system).toBeAValidSystem();
    },
  );
});
