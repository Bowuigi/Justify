import { describe, expect, it } from 'vitest';

import {
  expectedDiagnostic,
  makeQuery,
  makeRelation,
  makeRule,
  makeSystemWithPremises,
  makeValueSystem,
  ref,
} from './fixtures.ts';

describe('only-defined-relations valid and reserved names', () => {
  it('should accept premises and queries referencing defined or built-in relations', () => {
    const system = makeSystemWithPremises([
      { relation: 'check', args: [ref('item')] },
      { relation: 'prim_neq', args: [ref('item'), ref('item')] },
    ]);

    expect(system).toBeAValidSystem();
    expect(system).toHaveAValidQuery(makeQuery());
  });

  it('should report ODR-R without a conflicts location when defining a built-in relation', () => {
    const system = makeValueSystem({ prim_neq: makeRelation({ rules: [makeRule()] }) });

    expect(system).toBeASystemReturningValidationErrors(
      expectedDiagnostic(
        'ODR-R',
        ['Cannot define relation named ', { style: 'error', text: 'prim_neq' }, ', name reserved'],
        [],
        ['system', 'relations', 'prim_neq'],
      ),
    );
  });
});

describe('only-defined-relations premise errors', () => {
  it('should report ODR-P with singular hint when one relation exists', () => {
    const system = makeSystemWithPremises([{ relation: 'missing', args: [] }]);

    expect(system).toBeASystemReturningValidationErrors(
      expectedDiagnostic(
        'ODR-P',
        ['Undefined relation in premise: ', { style: 'error', text: 'missing' }],
        [['Expected ', 'relation: ', { style: 'correct', text: 'check' }]],
        ['system', 'relations', 'check', 'rules', 'base', 'premises', 0],
        ['system', 'relations'],
      ),
    );
  });

  it('should report ODR-P with plural hint when multiple relations exist', () => {
    const system = makeValueSystem({
      alpha: makeRelation({ rules: [makeRule({ premises: [{ relation: 'missing', args: [] }] })] }),
      beta: makeRelation(),
    });
    const expected = [
      'Expected ',
      'relations: ',
      { style: 'correct' as const, text: 'alpha' },
      ' or ',
      { style: 'correct' as const, text: 'beta' },
    ];

    expect(system).toBeASystemReturningValidationErrors(
      expectedDiagnostic(
        'ODR-P',
        ['Undefined relation in premise: ', { style: 'error', text: 'missing' }],
        [expected],
        ['system', 'relations', 'alpha', 'rules', 'base', 'premises', 0],
        ['system', 'relations'],
      ),
    );
  });
});

describe('only-defined-relations query errors', () => {
  it('should report ODR-Q with singular hint when one relation exists', () => {
    const system = makeValueSystem({ alpha: makeRelation() });
    const query = makeQuery({ relation: 'missing', args: [] });

    expect(system).toBeAQueryReturningValidationErrors(
      query,
      expectedDiagnostic(
        'ODR-Q',
        ['Undefined relation in query: ', { style: 'error', text: 'missing' }],
        [['Expected ', 'relation: ', { style: 'correct', text: 'alpha' }]],
        ['query'],
        ['system', 'relations'],
      ),
    );
  });

  it('should report ODR-Q with plural hint when multiple relations exist', () => {
    const system = makeValueSystem({ alpha: makeRelation(), beta: makeRelation() });
    const query = makeQuery({ relation: 'missing', args: [] });
    const expected = [
      'Expected ',
      'relations: ',
      { style: 'correct' as const, text: 'alpha' },
      ' or ',
      { style: 'correct' as const, text: 'beta' },
    ];

    expect(system).toBeAQueryReturningValidationErrors(
      query,
      expectedDiagnostic(
        'ODR-Q',
        ['Undefined relation in query: ', { style: 'error', text: 'missing' }],
        [expected],
        ['query'],
        ['system', 'relations'],
      ),
    );
  });
});
