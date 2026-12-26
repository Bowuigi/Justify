import type { QueryResult } from '@justify/core';
import { describe, expect, it } from 'vitest';

import {
  drvCon,
  drvLit,
  drvVar,
  drvZero,
  emptyConstraints,
  invalidIdDiagnostic,
  makeDerivation,
  makeQuery,
  makeQueryResult,
  makeRelation,
  makeValueSystem,
  ref,
} from './fixtures.ts';

describe('query validation paths', () => {
  const system = makeValueSystem({ check: makeRelation() });

  it('should accept a valid query', () => {
    const query = makeQuery({ literals: { lit_a: 'a' }, variables: { var_a: 'x' } });

    expect(system).toHaveAValidQuery(query);
  });

  it('should report VI-I at query root for an invalid query relation identifier', () => {
    const query = makeQuery({ relation: 'BadRel' });

    expect(system).toBeAQueryReturningValidationErrors(
      query,
      invalidIdDiagnostic('BadRel', ['query']),
    );
  });

  it('should report VI-I at query literals and variables paths for invalid map keys', () => {
    const badLitQuery = makeQuery({ literals: { BadLit: 'l' } });
    const badVarQuery = makeQuery({ variables: { BadVar: 'v' } });

    expect(system).toBeAQueryReturningValidationErrors(
      badLitQuery,
      invalidIdDiagnostic('BadLit', ['query', 'literals']),
    );
    expect(system).toBeAQueryReturningValidationErrors(
      badVarQuery,
      invalidIdDiagnostic('BadVar', ['query', 'variables']),
    );
  });

  it('should report VI-I at the query argument path for an invalid argument term', () => {
    const query = makeQuery({ args: [ref('BadArg')] });

    expect(system).toBeAQueryReturningValidationErrors(
      query,
      invalidIdDiagnostic('BadArg', ['query', 'args', 0]),
    );
  });
});

describe('query-result variable and constraint paths', () => {
  const system = makeValueSystem({ check: makeRelation() });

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

  it('should report VI-I at solution variables path for an invalid variable key', () => {
    const result = makeQueryResult({ variables: { BadKey: drvZero } });

    expect(system).toBeAQueryResultReturningValidationErrors(
      result,
      invalidIdDiagnostic('BadKey', ['query-result', 0, 'variables']),
    );
  });

  it('should report VI-I at variable value path for invalid var, con, and nested terms', () => {
    const varPath = ['query-result', 0, 'variables', 'item'];
    const withVar = (val: ReturnType<typeof drvVar>): QueryResult =>
      makeQueryResult({ variables: { item: val } });

    expect(system).toBeAQueryResultReturningValidationErrors(
      withVar(drvVar('BadVar')),
      invalidIdDiagnostic('BadVar', varPath),
    );
    expect(system).toBeAQueryResultReturningValidationErrors(
      makeQueryResult({ variables: { item: drvCon('BadFrom', 'zero') } }),
      invalidIdDiagnostic('BadFrom', varPath),
    );
    expect(system).toBeAQueryResultReturningValidationErrors(
      makeQueryResult({ variables: { item: drvCon('value', 'BadTag') } }),
      invalidIdDiagnostic('BadTag', varPath),
    );
    expect(system).toBeAQueryResultReturningValidationErrors(
      makeQueryResult({ variables: { item: drvCon('value', 'succ', [drvLit('BadNested')]) } }),
      invalidIdDiagnostic('BadNested', varPath),
    );
  });
});

describe('query-result constraint paths', () => {
  const system = makeValueSystem({ check: makeRelation() });

  it('should report VI-I at neq constraint a and b paths', () => {
    const result = makeQueryResult({
      constraints: {
        ...emptyConstraints(),
        neq: [{ a: drvLit('BadA'), b: drvVar('BadB') }],
      },
    });

    expect(system).toBeAQueryResultReturningValidationErrors(
      result,
      invalidIdDiagnostic('BadA', ['query-result', 0, 'constraints', 'neq', 0, 'a']),
    );
    expect(system).toBeAQueryResultReturningValidationErrors(
      result,
      invalidIdDiagnostic('BadB', ['query-result', 0, 'constraints', 'neq', 0, 'b']),
    );
  });
});

describe('query-result derivation paths', () => {
  const system = makeValueSystem({ check: makeRelation() });

  it('should report VI-I at derivation root for invalid relation and rule identifiers', () => {
    const result = makeQueryResult({
      derivation: makeDerivation({ relation: 'BadRel', rule: 'BadRule' }),
    });

    expect(system).toBeAQueryResultReturningValidationErrors(
      result,
      invalidIdDiagnostic('BadRel', ['query-result', 0, 'derivation']),
    );
    expect(system).toBeAQueryResultReturningValidationErrors(
      result,
      invalidIdDiagnostic('BadRule', ['query-result', 0, 'derivation']),
    );
  });

  it('should report VI-I at nested derivation premise and argument paths', () => {
    const result = makeQueryResult({
      derivation: makeDerivation({
        args: [drvLit('BadArg')],
        premises: [
          makeDerivation({
            relation: 'BadPremRel',
            args: [drvCon('value', 'succ', [drvVar('BadPremArg')])],
          }),
        ],
      }),
    });
    const base = ['query-result', 0, 'derivation'];

    expect(system).toBeAQueryResultReturningValidationErrors(
      result,
      invalidIdDiagnostic('BadArg', [...base, 'arguments', 0]),
    );
    expect(system).toBeAQueryResultReturningValidationErrors(
      result,
      invalidIdDiagnostic('BadPremRel', [...base, 'premises', 0]),
    );
    expect(system).toBeAQueryResultReturningValidationErrors(
      result,
      invalidIdDiagnostic('BadPremArg', [...base, 'premises', 0, 'arguments', 0]),
    );
  });
});
