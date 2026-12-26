import { queryResultFromJSONString } from '@justify/core';
import { describe, expect, it } from 'vitest';

import { missingPropertyDiagnostic, queryResultSolution } from './helpers.ts';

describe('queryResultFromJSONString', () => {
  it('should accept an empty not_con constraint list', () => {
    const input = JSON.stringify(queryResultSolution({ neq: [], not_con: [] }));

    const result = queryResultFromJSONString('<test>', input);

    expect(result.success).toBe(true);
  });

  it('should accept a well-shaped not_con constraint element', () => {
    const term = { is: 'con', from: 'number', tag: 'zero', args: [] };
    const input = JSON.stringify(
      queryResultSolution({ neq: [], not_con: [{ from: 'bool', tag: 'true', term }] }),
    );

    const result = queryResultFromJSONString('<test>', input);

    expect(result.success).toBe(true);
  });

  it('should reject a QueryResult missing not_con', () => {
    const input = JSON.stringify(queryResultSolution({ neq: [] }));

    const result = queryResultFromJSONString('<test>', input);

    expect(result).toEqual({
      success: false,
      diagnostics: [
        missingPropertyDiagnostic('<test>', 'not_con', ['solutions', 0, 'constraints']),
      ],
    });
  });

  it('should reject a not_con element missing term', () => {
    const input = JSON.stringify(
      queryResultSolution({ neq: [], not_con: [{ from: 'bool', tag: 'true' }] }),
    );

    const result = queryResultFromJSONString('<test>', input);

    expect(result).toEqual({
      success: false,
      diagnostics: [
        missingPropertyDiagnostic('<test>', 'term', ['solutions', 0, 'constraints', 'not_con', 0]),
      ],
    });
  });
});
