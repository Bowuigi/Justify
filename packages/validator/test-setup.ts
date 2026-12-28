import type { Diagnostic, Query, QueryResult, System } from '@justify/core';
import { expect } from 'vitest';

import { validateQuery, validateQueryResult, validateSystem } from './lib.ts';

export const TEST_SOURCE = '<test>';

type ExpectedErrors = Partial<Diagnostic> | ReadonlyArray<Partial<Diagnostic>>;

interface MatcherResult {
  pass: boolean;
  message: () => string;
}
type DiffPrinter = (expected: unknown, received: unknown) => string | undefined;

function isErrorList(value: ExpectedErrors): value is ReadonlyArray<Partial<Diagnostic>> {
  return Array.isArray(value);
}

function formatValidityResult(
  label: string,
  givenErrors: Array<Diagnostic>,
  isNot: boolean,
  printDiffOrStringify: DiffPrinter,
): MatcherResult {
  return {
    pass: givenErrors.length === 0,
    message: () => {
      if (isNot) {
        return `${label} is valid (when it's not supposed to be). Expected at least one validation error, received none ([]).`;
      }
      return `${label} is invalid. Reported errors:\n${printDiffOrStringify([], givenErrors) ?? ''}`;
    },
  };
}

function matchErrors(
  equals: (a: unknown, b: unknown) => boolean,
  givenErrors: Array<Diagnostic>,
  expected: ExpectedErrors,
): boolean {
  if (!isErrorList(expected)) {
    return givenErrors.some(actual => equals(actual, expect.objectContaining(expected)));
  }

  if (givenErrors.length !== expected.length) {
    return false;
  }

  const used = new Set<number>();
  for (const exp of expected) {
    const matchIndex = givenErrors.findIndex(
      (actual, idx) => !used.has(idx) && equals(actual, expect.objectContaining(exp)),
    );
    if (matchIndex === -1) {
      return false;
    }
    used.add(matchIndex);
  }
  return true;
}

function formatErrorsResult(
  label: string,
  givenErrors: Array<Diagnostic>,
  expected: ExpectedErrors,
  isNot: boolean,
  equals: (a: unknown, b: unknown) => boolean,
  printDiffOrStringify: DiffPrinter,
): MatcherResult {
  const pass = matchErrors(equals, givenErrors, expected);
  const kind = isErrorList(expected) ? 'exactly match' : 'partially match';
  return {
    pass,
    message: () => {
      if (isNot) {
        return `${label} validation errors ${kind} (when they shouldn't).\n${printDiffOrStringify(expected, givenErrors) ?? ''}`;
      }
      return `${label} validation errors don't ${kind}.\n${printDiffOrStringify(expected, givenErrors) ?? ''}`;
    },
  };
}

expect.extend({
  toBeAValidSystem(system: System) {
    const givenErrors = validateSystem(system, TEST_SOURCE);
    return formatValidityResult(
      'This System',
      givenErrors,
      this.isNot,
      this.utils.printDiffOrStringify,
    );
  },
  toHaveAValidQuery(system: System, query: Query) {
    const givenErrors = validateQuery(query, system, TEST_SOURCE);
    return formatValidityResult(
      'This Query',
      givenErrors,
      this.isNot,
      this.utils.printDiffOrStringify,
    );
  },
  toHaveAValidQueryResult(system: System, queryResult: QueryResult) {
    const givenErrors = validateQueryResult(queryResult, system, TEST_SOURCE);
    return formatValidityResult(
      'QueryResult',
      givenErrors,
      this.isNot,
      this.utils.printDiffOrStringify,
    );
  },
  toBeASystemReturningValidationErrors(system: System, errors: ExpectedErrors) {
    const givenErrors = validateSystem(system, TEST_SOURCE);
    return formatErrorsResult(
      'System',
      givenErrors,
      errors,
      this.isNot,
      this.equals,
      this.utils.printDiffOrStringify,
    );
  },
  toBeAQueryReturningValidationErrors(system: System, query: Query, errors: ExpectedErrors) {
    const givenErrors = validateQuery(query, system, TEST_SOURCE);
    return formatErrorsResult(
      'Query',
      givenErrors,
      errors,
      this.isNot,
      this.equals,
      this.utils.printDiffOrStringify,
    );
  },
  toBeAQueryResultReturningValidationErrors(
    system: System,
    queryResult: QueryResult,
    errors: ExpectedErrors,
  ) {
    const givenErrors = validateQueryResult(queryResult, system, TEST_SOURCE);
    return formatErrorsResult(
      'QueryResult',
      givenErrors,
      errors,
      this.isNot,
      this.equals,
      this.utils.printDiffOrStringify,
    );
  },
});
