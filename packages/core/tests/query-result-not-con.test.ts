import { queryResultFromJSONString } from '@justify/core';
import { describe, expect, it } from 'vitest';

import { missingPropertyDiagnostic, queryResultSolution, TEST_SOURCE } from './helpers.ts';

describe('queryResultFromJSONString', () => {
  it('should accept an empty not_con constraint list', () => {
    const expected = queryResultSolution({ neq: [], not_con: [] });

    const result = queryResultFromJSONString(TEST_SOURCE, JSON.stringify(expected));

    expect(result).toEqual({ success: true, value: expected });
  });

  it('should accept a well-shaped not_con constraint element', () => {
    const term = { is: 'con', from: 'number', tag: 'zero', args: [] };
    const expected = queryResultSolution({
      neq: [],
      not_con: [{ from: 'bool', tag: 'true', term }],
    });

    const result = queryResultFromJSONString(TEST_SOURCE, JSON.stringify(expected));

    expect(result).toEqual({ success: true, value: expected });
  });

  it('should reject a QueryResult missing not_con', () => {
    const input = JSON.stringify(queryResultSolution({ neq: [] }));

    const result = queryResultFromJSONString(TEST_SOURCE, input);

    expect(result).toEqual({
      success: false,
      diagnostics: [
        missingPropertyDiagnostic(TEST_SOURCE, 'not_con', ['solutions', 0, 'constraints']),
      ],
    });
  });

  it('should reject a not_con element missing term', () => {
    const input = JSON.stringify(
      queryResultSolution({ neq: [], not_con: [{ from: 'bool', tag: 'true' }] }),
    );

    const result = queryResultFromJSONString(TEST_SOURCE, input);

    expect(result).toEqual({
      success: false,
      diagnostics: [
        missingPropertyDiagnostic(TEST_SOURCE, 'term', [
          'solutions',
          0,
          'constraints',
          'not_con',
          0,
        ]),
      ],
    });
  });
});
