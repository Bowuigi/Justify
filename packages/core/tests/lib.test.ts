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

fc.configureGlobal({ seed: 2026 });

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
