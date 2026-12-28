import { fc, it } from '@fast-check/vitest';
import {
  queryFromJSONString,
  queryResultFromJSONString,
  systemFromJSONString,
} from '@justify/core';
import { describe, expect } from 'vitest';

import {
  expectInvalidSyntaxDiagnostic,
  expectWellFormedLoadResult,
  minimalQuery,
  minimalQueryResult,
  minimalSystem,
  missingPropertyDiagnostic,
  systemWithInvalidFixity,
} from './helpers.ts';

const validSystemArb = fc.record({
  description: fc.string(),
  syntax: fc.constant({}),
  relations: fc.constant({}),
});

const validQueryArb = fc.record({
  relation: fc.string(),
  max_results: fc.integer({ min: 0, max: 65_535 }),
  variables: fc.dictionary(fc.string(), fc.string()),
  literals: fc.dictionary(fc.string(), fc.string()),
  args: fc.constant([]),
});

const validQueryResultArb = fc.record({
  count: fc.integer({ min: 0, max: 65_535 }),
  solutions: fc.constant([]),
});

const nearValidQueryArb = validQueryArb.chain(query =>
  fc.oneof(
    fc.constant({ ...query, relation: 123 }),
    fc.constant({ ...query, max_results: 'one' }),
    fc.constant({ ...query, args: 'bad' }),
    fc.constant({ ...query, extra_field: true }),
    fc.constant(
      (() => {
        const { relation: _dropped, ...rest } = query;
        return rest;
      })(),
    ),
  ),
);

const loaders = [
  {
    name: 'systemFromJSONString',
    load: systemFromJSONString,
    valid: minimalSystem,
    invalidSyntax: '{not valid json',
    expectedSyntaxError: "Expected property name or '}'",
  },
  {
    name: 'queryFromJSONString',
    load: queryFromJSONString,
    valid: minimalQuery,
    invalidSyntax: '[',
    expectedSyntaxError: 'Unexpected end of JSON input',
  },
  {
    name: 'queryResultFromJSONString',
    load: queryResultFromJSONString,
    valid: minimalQueryResult,
    invalidSyntax: '',
    expectedSyntaxError: 'Unexpected end of JSON input',
  },
];

describe.each(loaders)('$name', ({ load, valid, invalidSyntax, expectedSyntaxError }) => {
  it('should load a valid JSON string', () => {
    const value = valid();

    const result = load('input.json', JSON.stringify(value));

    expect(result).toEqual({ success: true, value });
  });

  it('should report a json-parsing diagnostic for invalid JSON syntax', () => {
    const result = load('broken.json', invalidSyntax);

    expectInvalidSyntaxDiagnostic(result, 'broken.json', expectedSyntaxError);
  });

  it.prop([fc.string(), fc.string()])(
    'should never throw for arbitrary input strings',
    (filename, input) => {
      const result = load(filename, input);

      expectWellFormedLoadResult(result, filename);
    },
  );

  it.prop([fc.string(), fc.jsonValue()])(
    'should never throw for any JSON value and preserve diagnostic shape',
    (filename, value) => {
      const result = load(filename, JSON.stringify(value));

      expectWellFormedLoadResult(result, filename);
    },
  );
});

describe('round-trip and near-valid schema properties', () => {
  it.prop([fc.string(), validSystemArb])(
    'should round-trip any valid minimal system shape',
    (filename, system) => {
      const result = systemFromJSONString(filename, JSON.stringify(system));

      expect(result).toEqual({ success: true, value: system });
    },
  );

  it.prop([fc.string(), validQueryArb])(
    'should round-trip any valid query with variable and literal maps',
    (filename, query) => {
      const result = queryFromJSONString(filename, JSON.stringify(query));

      expect(result).toEqual({ success: true, value: query });
    },
  );

  it.prop([fc.string(), validQueryResultArb])(
    'should round-trip any valid empty query result shape',
    (filename, queryResult) => {
      const result = queryResultFromJSONString(filename, JSON.stringify(queryResult));

      expect(result).toEqual({ success: true, value: queryResult });
    },
  );

  it.prop([fc.string(), nearValidQueryArb])(
    'should reject near-valid queries with well-formed diagnostics',
    (filename, nearValid) => {
      const result = queryFromJSONString(filename, JSON.stringify(nearValid));

      expect(result.success).toBe(false);
      expectWellFormedLoadResult(result, filename);
    },
  );

  it.prop([fc.string(), fc.string(), nearValidQueryArb])(
    'should produce identical diagnostics except source for different filenames',
    (filenameA, filenameB, nearValid) => {
      const input = JSON.stringify(nearValid);

      const resultA = queryFromJSONString(filenameA, input);
      const resultB = queryFromJSONString(filenameB, input);

      expect.assert(!resultA.success && !resultB.success);
      expect(resultA.diagnostics.map(({ source: _source, ...rest }) => rest)).toEqual(
        resultB.diagnostics.map(({ source: _source, ...rest }) => rest),
      );
    },
  );
});

describe('multi-error schema validation', () => {
  it('should report multiple diagnostics when a document violates multiple schema constraints', () => {
    const broken = {
      ...minimalQuery(),
      relation: 42,
      max_results: 'bad',
      args: [{ is: 'bogus' }],
    };

    const result = queryFromJSONString('multi.json', JSON.stringify(broken));

    expect.assert(!result.success);
    expect(result.diagnostics.length).toBeGreaterThanOrEqual(2);
    expectWellFormedLoadResult(result, 'multi.json');
  });
});

describe('systemFromJSONString', () => {
  it('should report empty hints and empty relatedLocations for a non-object root', () => {
    const result = systemFromJSONString('root.json', 'null');

    expect(result).toEqual({
      success: false,
      diagnostics: [
        {
          origin: 'json-parsing',
          source: 'root.json',
          message: ['expected JSON object, got null'],
          hints: [],
          relatedLocations: [],
        },
      ],
    });
  });
});

describe('systemFromJSONString diagnostics', () => {
  it('should report hints and relatedLocations for a nested schema error with suggestions', () => {
    const result = systemFromJSONString('system.json', JSON.stringify(systemWithInvalidFixity()));

    expect(result).toEqual({
      success: false,
      diagnostics: [
        {
          origin: 'json-parsing',
          source: 'system.json',
          message: ['unexpected "bogus"'],
          hints: [
            [
              'Did you mean ',
              'any of those: ',
              { style: 'correct', text: 'infix' },
              ', ',
              { style: 'correct', text: 'prefix' },
              ', ',
              { style: 'correct', text: 'postfix' },
              ' or ',
              { style: 'correct', text: 'none' },
            ],
          ],
          relatedLocations: [
            {
              label: 'In',
              location: { is: 'path', path: ['syntax', 'bool', 'grammar', 0, 'fixity'] },
            },
          ],
        },
      ],
    });
  });
});

describe('queryFromJSONString diagnostics', () => {
  it('should report hints and path for an unexpected term discriminator', () => {
    const query = { ...minimalQuery(), args: [{ is: 'bogus' }] };

    const result = queryFromJSONString('query.json', JSON.stringify(query));

    expect(result).toEqual({
      success: false,
      diagnostics: [
        {
          origin: 'json-parsing',
          source: 'query.json',
          message: ['unexpected "bogus"'],
          hints: [
            [
              'Did you mean ',
              'any of those: ',
              { style: 'correct', text: 'con' },
              ' or ',
              { style: 'correct', text: 'ref' },
            ],
          ],
          relatedLocations: [{ label: 'In', location: { is: 'path', path: ['args', 0, 'is'] } }],
        },
      ],
    });
  });
});

describe('queryResultFromJSONString diagnostics', () => {
  it('should report empty hints and non-empty path for a missing nested required property', () => {
    const queryResult = { count: 1, solutions: [{ variables: {} }] };

    const result = queryResultFromJSONString('result.json', JSON.stringify(queryResult));

    expect(result).toEqual({
      success: false,
      diagnostics: [missingPropertyDiagnostic('result.json', 'constraints', ['solutions', 0])],
    });
  });

  it('should report suggestions and path for an unexpected property on a solution', () => {
    const queryResult = {
      count: 1,
      solutions: [{ variables: {}, constraints: { neq: [], not_con: [] }, extra: true }],
    };

    const result = queryResultFromJSONString('result.json', JSON.stringify(queryResult));

    expect(result).toEqual({
      success: false,
      diagnostics: [
        {
          origin: 'json-parsing',
          source: 'result.json',
          message: ['unexpected properties: "extra"'],
          hints: [
            [
              'Did you mean ',
              'any of those: ',
              { style: 'correct', text: 'variables' },
              ', ',
              { style: 'correct', text: 'constraints' },
              ' or ',
              { style: 'correct', text: 'derivation' },
            ],
          ],
          relatedLocations: [{ label: 'In', location: { is: 'path', path: ['solutions', 0] } }],
        },
      ],
    });
  });
});
