import { describe, expect, it } from 'vitest';

import {
  con,
  expectedDiagnostic,
  flagSyntax,
  makeRelation,
  makeRule,
  makeSystemWithPremises,
  makeValueSystem,
  ref,
} from './fixtures.ts';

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

  it('should report ODS-S with singular hint for an undefined argument syntax category', () => {
    const system = makeValueSystem({
      check: makeRelation({ arguments: [{ from: 'missing', id: 'item', tex: 'v' }] }),
    });
    const diag = expectedDiagnostic(
      'ODS-S',
      ['Undefined syntax category ', { style: 'error', text: 'missing' }],
      [['Expected ', 'identifier: ', { style: 'correct', text: 'value' }]],
      ['system', 'relations', 'check', 'arguments', 'item'],
      ['system', 'syntax'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });

  it('should report ODS-S with plural hint when multiple syntax categories exist', () => {
    const system = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ patterns: { item: con('missing', 'zero') } })] }),
    });
    system.syntax.flag = flagSyntax;
    const hint = [
      'Expected ',
      'any of the following: ',
      { style: 'correct' as const, text: 'value' },
      ' or ',
      { style: 'correct' as const, text: 'flag' },
    ];
    const diag = expectedDiagnostic(
      'ODS-S',
      ['Undefined syntax category ', { style: 'error', text: 'missing' }],
      [hint],
      ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
      ['system', 'syntax'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });
});

describe('only-defined-syntax constructors', () => {
  it('should report ODS-C with plural hint for an undefined constructor in a pattern', () => {
    const system = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ patterns: { item: con('value', 'missing') } })] }),
    });
    const message = [
      'Undefined constructor ',
      { style: 'error' as const, text: 'missing' },
      ' in syntax category ',
      { style: 'correct' as const, text: 'value' },
    ];
    const hint = [
      'Expected ',
      'any of the following: ',
      { style: 'correct' as const, text: 'zero' },
      ' or ',
      { style: 'correct' as const, text: 'succ' },
    ];
    const diag = expectedDiagnostic(
      'ODS-C',
      message,
      [hint],
      ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
      ['system', 'syntax', 'value'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });
});

describe('only-defined-syntax single constructor', () => {
  it('should report ODS-C with singular hint when the syntax category has one constructor', () => {
    const system = makeValueSystem({
      check: makeRelation({
        arguments: [{ from: 'flag', id: 'item', tex: 'b' }],
        rules: [makeRule({ patterns: { item: con('flag', 'missing') } })],
      }),
    });
    system.syntax.flag = flagSyntax;
    const message = [
      'Undefined constructor ',
      { style: 'error' as const, text: 'missing' },
      ' in syntax category ',
      { style: 'correct' as const, text: 'flag' },
    ];
    const diag = expectedDiagnostic(
      'ODS-C',
      message,
      [['Expected ', 'identifier: ', { style: 'correct', text: 'on' }]],
      ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'],
      ['system', 'syntax', 'flag'],
    );

    expect(system).toBeASystemReturningValidationErrors(diag);
  });
});

describe('only-defined-syntax primitive guards', () => {
  it('should report ODS-P and not ODS-S when a constructor uses primitive literal', () => {
    const system = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ patterns: { item: con('literal', 'x') } })] }),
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
  });

  it('should report ODS-P when a prim_not_con tag uses primitive literal', () => {
    const system = makeSystemWithPremises([
      { relation: 'prim_not_con', args: [con('literal', 'x'), ref('item')] },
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
  });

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
