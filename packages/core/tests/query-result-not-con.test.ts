import { queryResultFromJSONString, type Diagnostic, type QueryResult } from '@justify/core';
import { describe, expect, it } from 'vitest';

function flatten(message: Diagnostic['message']): string {
  return message.map(part => (typeof part === 'string' ? part : part.text)).join('');
}

function solution(constraints: unknown): QueryResult {
  return { count: 1, solutions: [{ variables: {}, constraints }] } as QueryResult;
}

function load(
  json: unknown,
): { success: false; diagnostics: Array<Diagnostic> } | { success: true } {
  return queryResultFromJSONString('<test>', JSON.stringify(json));
}

function hasMissingProperty(diagnostics: Array<Diagnostic>, property: string): boolean {
  return diagnostics.some(diagnostic =>
    flatten(diagnostic.message).includes(`missing required property "${property}"`),
  );
}

describe('not_con constraint in QueryResult', () => {
  it('rejects a QueryResult without not_con', () => {
    const result = load(solution({ neq: [] }));

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(hasMissingProperty(result.diagnostics, 'not_con')).toBe(true);
    }
  });

  it('accepts not_con: []', () => {
    expect(load(solution({ neq: [], not_con: [] })).success).toBe(true);
  });

  it('rejects a not_con element that misses term', () => {
    const result = load(solution({ neq: [], not_con: [{ from: 'bool', tag: 'true' }] }));

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(hasMissingProperty(result.diagnostics, 'term')).toBe(true);
    }
  });

  it('accepts a well-shaped not_con element', () => {
    expect(
      load(
        solution({
          neq: [],
          not_con: [
            {
              from: 'bool',
              tag: 'true',
              term: { is: 'con', from: 'number', tag: 'zero', args: [] },
            },
          ],
        }),
      ).success,
    ).toBe(true);
  });
});
