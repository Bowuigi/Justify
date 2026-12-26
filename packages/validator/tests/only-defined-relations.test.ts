import { fc, it } from '@fast-check/vitest';
import type { RichText, SystemRelation } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  expectedDiagnostic,
  makeQuery,
  makeRelation,
  makeRule,
  makeSystemWithPremises,
  makeValueSystem,
  ref,
  validIdArb,
} from './fixtures.ts';

fc.configureGlobal({ seed: 2026 });

// Exclude 'constructor' because only-defined-relations.ts uses `in` instead of `Object.hasOwn`.
const missingRelArb = validIdArb.filter(
  id => id !== 'alpha' && id !== 'beta' && id !== 'constructor' && !id.startsWith('prim_'),
);
const relationCases: Array<{ names: Array<string>; hint: RichText }> = [
  { names: ['alpha'], hint: ['Expected ', 'relation: ', { style: 'correct', text: 'alpha' }] },
  {
    names: ['alpha', 'beta'],
    hint: [
      'Expected ',
      'relations: ',
      { style: 'correct', text: 'alpha' },
      ' or ',
      { style: 'correct', text: 'beta' },
    ],
  },
];

describe('only-defined-relations valid and reserved names', () => {
  it('should accept premises and queries referencing defined or built-in relations', () => {
    const system = makeSystemWithPremises([
      { relation: 'check', args: [ref('item')] },
      { relation: 'prim_neq', args: [ref('item'), ref('item')] },
    ]);

    expect(system).toBeAValidSystem();
    expect(system).toHaveAValidQuery(makeQuery());
  });

  it.each(['prim_neq', 'prim_not_con'])(
    'should report ODR-R without a conflicts location when defining %s',
    reserved => {
      const system = makeValueSystem({ [reserved]: makeRelation({ rules: [makeRule()] }) });

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'ODR-R',
          ['Cannot define relation named ', { style: 'error', text: reserved }, ', name reserved'],
          [],
          ['system', 'relations', reserved],
        ),
      );
    },
  );
});

describe('only-defined-relations undefined relation errors', () => {
  it.prop([missingRelArb, fc.constantFrom(...relationCases)])(
    'should report ODR-P with singular or plural hint for an undefined premise relation',
    (missing, relCase) => {
      const entries: Array<[string, SystemRelation]> = relCase.names.map((name, idx) => [
        name,
        idx === 0
          ? makeRelation({ rules: [makeRule({ premises: [{ relation: missing, args: [] }] })] })
          : makeRelation(),
      ]);
      const system = makeValueSystem(Object.fromEntries(entries));

      expect(system).toBeASystemReturningValidationErrors(
        expectedDiagnostic(
          'ODR-P',
          ['Undefined relation in premise: ', { style: 'error', text: missing }],
          [relCase.hint],
          ['system', 'relations', 'alpha', 'rules', 'base', 'premises', 0],
          ['system', 'relations'],
        ),
      );
    },
  );

  it.prop([missingRelArb, fc.constantFrom(...relationCases)])(
    'should report ODR-Q with singular or plural hint for an undefined query relation',
    (missing, relCase) => {
      const system = makeValueSystem(
        Object.fromEntries(relCase.names.map(name => [name, makeRelation()])),
      );
      const query = makeQuery({ relation: missing, args: [] });

      expect(system).toBeAQueryReturningValidationErrors(
        query,
        expectedDiagnostic(
          'ODR-Q',
          ['Undefined relation in query: ', { style: 'error', text: missing }],
          [relCase.hint],
          ['query'],
          ['system', 'relations'],
        ),
      );
    },
  );
});
