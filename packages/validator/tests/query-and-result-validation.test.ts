import { fc, it } from '@fast-check/vitest';
import type { DerivationTerm, QueryResult } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  drvCon,
  drvLit,
  drvVar,
  drvZero,
  emptyConstraints,
  invalidIdArb,
  invalidIdDiagnostic,
  makeDerivation,
  makeQuery,
  makeQueryResult,
  makeRelation,
  makeValueSystem,
  ref,
} from './fixtures.ts';

const system = makeValueSystem({ check: makeRelation() });

function nestDrvSucc(depth: number, leaf: DerivationTerm): DerivationTerm {
  let term = leaf;
  for (let idx = 0; idx < depth; idx++) {
    term = drvCon('value', 'succ', [term]);
  }
  return term;
}

describe('query validation paths', () => {
  it('should accept a valid query', () => {
    const query = makeQuery({ literals: { lit_a: 'a' }, variables: { var_a: 'x' } });

    expect(system).toHaveAValidQuery(query);
  });

  it.prop([invalidIdArb])(
    'should report VI-I at query relation, literals, variables, and argument paths',
    badId => {
      expect(system).toBeAQueryReturningValidationErrors(
        makeQuery({ relation: badId }),
        invalidIdDiagnostic(badId, ['query']),
      );
      expect(system).toBeAQueryReturningValidationErrors(
        makeQuery({ literals: { [badId]: 'l' } }),
        invalidIdDiagnostic(badId, ['query', 'literals']),
      );
      expect(system).toBeAQueryReturningValidationErrors(
        makeQuery({ variables: { [badId]: 'v' } }),
        invalidIdDiagnostic(badId, ['query', 'variables']),
      );
      expect(system).toBeAQueryReturningValidationErrors(
        makeQuery({ args: [ref(badId)] }),
        invalidIdDiagnostic(badId, ['query', 'args', 0]),
      );
    },
  );
});

describe('query-result variable paths', () => {
  it('should accept a query result with valid variables, constraints, and nested derivation', () => {
    const result = makeQueryResult({
      variables: { item: drvCon('value', 'succ', [drvLit('lit_a')]) },
      constraints: {
        neq: [{ a: drvVar('x'), b: drvZero }],
        not_con: [{ from: 'value', tag: 'zero', term: drvVar('y') }],
      },
      derivation: makeDerivation({
        premises: [makeDerivation({ args: [drvCon('value', 'succ', [drvZero])] })],
      }),
    });

    expect(system).toHaveAValidQueryResult(result);
  });

  it.prop([invalidIdArb, fc.integer({ min: 0, max: 4 })])(
    'should report VI-I at solution variable key, value, and nested term paths',
    (badId, depth) => {
      const varPath = ['query-result', 0, 'variables', 'item'];

      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(
          makeQueryResult({ variables: { [badId]: drvZero } }),
          invalidIdDiagnostic(badId, ['query-result', 0, 'variables']),
        );
      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(
          makeQueryResult({ variables: { item: drvVar(badId) } }),
          invalidIdDiagnostic(badId, varPath),
        );
      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(
          makeQueryResult({ variables: { item: drvCon(badId, 'zero') } }),
          invalidIdDiagnostic(badId, varPath),
        );
      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(
          makeQueryResult({ variables: { item: drvCon('value', badId) } }),
          invalidIdDiagnostic(badId, varPath),
        );
      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(
          makeQueryResult({ variables: { item: nestDrvSucc(depth, drvLit(badId)) } }),
          invalidIdDiagnostic(badId, varPath),
        );
    },
  );
});

describe('query-result second solution variable paths', () => {
  it.prop([invalidIdArb])(
    'should report VI-I with the second solution index for invalid variables in solution 1',
    badId => {
      const result: QueryResult = {
        count: 2,
        solutions: [
          { variables: {}, constraints: emptyConstraints() },
          { variables: { item: drvLit(badId) }, constraints: emptyConstraints() },
        ],
      };

      expect(system).toBeAQueryResultReturningValidationErrors(result, [
        invalidIdDiagnostic(badId, ['query-result', 1, 'variables', 'item']),
      ]);
    },
  );
});

describe('query-result constraint paths', () => {
  it.prop([fc.uniqueArray(invalidIdArb, { minLength: 2, maxLength: 2 })])(
    'should report VI-I at neq constraint a and b paths',
    ([badA, badB]) => {
      const result = makeQueryResult({
        constraints: { ...emptyConstraints(), neq: [{ a: drvLit(badA!), b: drvVar(badB!) }] },
      });

      expect(system).toBeAQueryResultReturningValidationErrors(
        result,
        invalidIdDiagnostic(badA!, ['query-result', 0, 'constraints', 'neq', 0, 'a']),
      );
      expect(system).toBeAQueryResultReturningValidationErrors(
        result,
        invalidIdDiagnostic(badB!, ['query-result', 0, 'constraints', 'neq', 0, 'b']),
      );
    },
  );
});

describe('query-result derivation paths', () => {
  it.prop([
    fc.uniqueArray(invalidIdArb, { minLength: 5, maxLength: 5 }),
    fc.integer({ min: 0, max: 4 }),
  ])(
    'should report VI-I at derivation root, argument, and nested premise paths',
    ([badRel, badRule, badArg, badPremRel, badPremArg], depth) => {
      const base = ['query-result', 0, 'derivation'];
      const result = makeQueryResult({
        derivation: makeDerivation({
          relation: badRel!,
          rule: badRule!,
          args: [drvLit(badArg!)],
          premises: [
            makeDerivation({
              relation: badPremRel!,
              args: [nestDrvSucc(depth, drvVar(badPremArg!))],
            }),
          ],
        }),
      });

      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(result, invalidIdDiagnostic(badRel!, base));
      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(result, invalidIdDiagnostic(badRule!, base));
      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(
          result,
          invalidIdDiagnostic(badArg!, [...base, 'arguments', 0]),
        );
      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(
          result,
          invalidIdDiagnostic(badPremRel!, [...base, 'premises', 0]),
        );
      expect
        .soft(system)
        .toBeAQueryResultReturningValidationErrors(
          result,
          invalidIdDiagnostic(badPremArg!, [...base, 'premises', 0, 'arguments', 0]),
        );
    },
  );
});

describe('query-result deeply nested derivation paths', () => {
  it.prop([invalidIdArb])(
    'should report VI-I at a deeply nested derivation premise path',
    badId => {
      const badLeaf = drvCon('value', 'succ', [drvLit(badId)]);
      const inner = makeDerivation({ args: [badLeaf] });
      const middle = makeDerivation({ premises: [inner] });
      const result = makeQueryResult({ derivation: makeDerivation({ premises: [middle] }) });

      expect(system).toBeAQueryResultReturningValidationErrors(result, [
        invalidIdDiagnostic(badId, [
          'query-result',
          0,
          'derivation',
          'premises',
          0,
          'premises',
          0,
          'arguments',
          0,
        ]),
      ]);
    },
  );
});
