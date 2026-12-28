import 'vitest';
import type { Diagnostic, Query, QueryResult } from '@justify/core';

type ExpectedErrors = Partial<Diagnostic> | ReadonlyArray<Partial<Diagnostic>>;

declare module 'vitest' {
  interface Matchers<R, T> {
    toBeAValidSystem: () => R;
    toHaveAValidQuery: (query: Query) => R;
    toHaveAValidQueryResult: (queryResult: QueryResult) => R;
    toBeASystemReturningValidationErrors: (errors: ExpectedErrors) => R;
    toBeAQueryReturningValidationErrors: (query: Query, errors: ExpectedErrors) => R;
    toBeAQueryResultReturningValidationErrors: (
      queryResult: QueryResult,
      errors: ExpectedErrors,
    ) => R;
  }
}
