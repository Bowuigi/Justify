import { fc, it } from '@fast-check/vitest';
import type { RichText } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  con,
  expectedDiagnostic,
  makeFlagSyntax,
  makeRelation,
  makeRule,
  makeSystemWithPremises,
  makeValueSystem,
  ref,
  validIdArb,
} from './fixtures.ts';

// Exclude 'constructor' because only-defined-syntax.ts uses `in` instead of `Object.hasOwn`.
const missingCatArb = validIdArb.filter(
  id => id !== 'value' && id !== 'flag' && id !== 'literal' && id !== 'constructor',
);
const missingConArb = validIdArb.filter(id => id !== 'zero' && id !== 'succ' && id !== 'on');
const conCases: Array<{ cat: string; hint: RichText }> = [
  {
    cat: 'value',
    hint: [
      'Expected ',
      'any of the following: ',
      { style: 'correct', text: 'zero' },
      ' or ',
      { style: 'correct', text: 'succ' },
    ],
  },
  {
    cat: 'flag',
    hint: ['Expected ', 'identifier: ', { style: 'correct', text: 'on' }],
  },
];

describe('only-defined-syntax categories', () => {
  it('should allow the primitive literal category in argument declarations', () => {
    const system = makeValueSystem({
      has_name: makeRelation({
        arguments: [{ from: 'literal', id: 'name', tex: 'x' }],
        rules: [makeRule({ variables: { name: 'x' }, patterns: { name: ref('name') } })],
      }),
    });

    expect(system).toBeAValidSystem();
  });

  it.prop([missingCatArb])(
    'should report ODS-S with empty hint when no syntax categories are defined',
    missing => {
      const system = {
        ...makeValueSystem({
          check: makeRelation({ arguments: [{ from: missing, id: 'item', tex: 'v' }] }),
        }),
        syntax: {},
      };

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'ODS-S',
          ['Undefined syntax category ', { style: 'error', text: missing }],
          [['Expected ', 'any of the following: <empty>']],
          ['system', 'relations', 'check', 'arguments', 'item'],
          ['system', 'syntax'],
        ),
      );
    },
  );

  it.prop([missingCatArb])(
    'should report ODS-S with singular hint for an undefined argument category',
    missing => {
      const system = makeValueSystem({
        check: makeRelation({ arguments: [{ from: missing, id: 'item', tex: 'v' }] }),
      });

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'ODS-S',
          ['Undefined syntax category ', { style: 'error', text: missing }],
          [['Expected ', 'identifier: ', { style: 'correct', text: 'value' }]],
          ['system', 'relations', 'check', 'arguments', 'item'],
          ['system', 'syntax'],
        ),
      );
    },
  );
});

describe('only-defined-syntax pattern categories', () => {
  it.prop([missingCatArb])(
    'should report ODS-S with plural hint for an undefined constructor pattern category',
    missing => {
      const base = makeValueSystem({
        check: makeRelation({ rules: [makeRule({ patterns: { item: con(missing, 'zero') } })] }),
      });
      const system = { ...base, syntax: { ...base.syntax, flag: makeFlagSyntax() } };
      const hint: RichText = [
        'Expected ',
        'any of the following: ',
        { style: 'correct', text: 'value' },
        ' or ',
        { style: 'correct', text: 'flag' },
      ];

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'ODS-S',
          ['Undefined syntax category ', { style: 'error', text: missing }],
          [hint],
          ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
          ['system', 'syntax'],
        ),
      );
    },
  );

  it.prop([missingCatArb])(
    'should report ODS-S with comma-separated hint when three syntax categories are defined',
    missing => {
      const base = makeValueSystem({
        check: makeRelation({ rules: [makeRule({ patterns: { item: con(missing, 'zero') } })] }),
      });
      const system = {
        ...base,
        syntax: { ...base.syntax, flag: makeFlagSyntax(), extra: makeFlagSyntax() },
      };
      const hint: RichText = [
        'Expected ',
        'any of the following: ',
        { style: 'correct', text: 'value' },
        ', ',
        { style: 'correct', text: 'flag' },
        ' or ',
        { style: 'correct', text: 'extra' },
      ];

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'ODS-S',
          ['Undefined syntax category ', { style: 'error', text: missing }],
          [hint],
          ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
          ['system', 'syntax'],
        ),
      );
    },
  );
});

describe('only-defined-syntax constructors', () => {
  it.prop([missingConArb, fc.constantFrom(...conCases)])(
    'should report ODS-C with singular or plural hint for an undefined constructor',
    (missing, conCase) => {
      const base = makeValueSystem({
        check: makeRelation({
          arguments: [{ from: conCase.cat, id: 'item', tex: 'v' }],
          rules: [makeRule({ patterns: { item: con(conCase.cat, missing) } })],
        }),
      });
      const system = { ...base, syntax: { ...base.syntax, flag: makeFlagSyntax() } };
      const message: RichText = [
        'Undefined constructor ',
        { style: 'error', text: missing },
        ' in syntax category ',
        { style: 'correct', text: conCase.cat },
      ];

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'ODS-C',
          message,
          [conCase.hint],
          ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
          ['system', 'syntax', conCase.cat],
        ),
      );
    },
  );
});

describe('only-defined-syntax primitive guards', () => {
  it.prop([validIdArb])(
    'should report ODS-P and not ODS-S when a pattern constructor uses primitive literal',
    tag => {
      const system = makeValueSystem({
        check: makeRelation({ rules: [makeRule({ patterns: { item: con('literal', tag) } })] }),
      });

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'ODS-P',
          ['Primitive ', { style: 'error', text: 'literal' }, ' not allowed here'],
          [],
          ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
        ),
      );
      expect(system).not.toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    },
  );

  it.prop([validIdArb])(
    'should report ODS-P and not ODS-S when a prim_not_con tag uses primitive literal',
    tag => {
      const system = makeSystemWithPremises([
        { relation: 'prim_not_con', args: [con('literal', tag), ref('item')] },
      ]);

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'ODS-P',
          ['Primitive ', { style: 'error', text: 'literal' }, ' not allowed here'],
          [],
          ['system', 'relations', 'check', 'rules', 'base', 'premises', 0, 'arguments', 0],
        ),
      );
      expect(system).not.toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    },
  );

  it('should ignore ref terms during primitive tag syntax checks', () => {
    const system = makeSystemWithPremises([
      { relation: 'prim_not_con', args: [ref('item'), ref('item')] },
    ]);

    expect(system).toBeASystemReturningValidationErrors({ code: 'CAC-T' });
    expect(system).not.toBeASystemReturningValidationErrors({ code: 'ODS-S' });
    expect(system).not.toBeASystemReturningValidationErrors({ code: 'ODS-C' });
    expect(system).not.toBeASystemReturningValidationErrors({ code: 'ODS-P' });
  });
});
