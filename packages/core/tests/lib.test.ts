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

describe('systemFromJSONString', () => {
  it('should load a valid System JSON string', () => {
    const system = minimalSystem();

    const result = systemFromJSONString('nat.json', JSON.stringify(system));

    expect(result).toEqual({ success: true, value: system });
  });

  it('should report a json-parsing diagnostic for invalid JSON syntax', () => {
    const result = systemFromJSONString('broken.json', '{not valid json');

    expectInvalidSyntaxDiagnostic(result, 'broken.json', "Expected property name or '}'");
  });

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

  it.prop([fc.string(), fc.string()])(
    'should never throw for arbitrary input strings',
    (filename, input) => {
      const result = systemFromJSONString(filename, input);

      expectWellFormedLoadResult(result, filename);
    },
  );

  it.prop([fc.string(), fc.jsonValue()])(
    'should never throw for any JSON value and preserve diagnostic shape',
    (filename, value) => {
      const result = systemFromJSONString(filename, JSON.stringify(value));

      expectWellFormedLoadResult(result, filename);
    },
  );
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

describe('queryFromJSONString', () => {
  it('should load a valid Query JSON string', () => {
    const query = minimalQuery();

    const result = queryFromJSONString('query.json', JSON.stringify(query));

    expect(result).toEqual({ success: true, value: query });
  });

  it('should report a json-parsing diagnostic for invalid JSON syntax', () => {
    const result = queryFromJSONString('broken-query.json', '[');

    expectInvalidSyntaxDiagnostic(result, 'broken-query.json', 'Unexpected end of JSON input');
  });

  it.prop([fc.string(), fc.jsonValue()])(
    'should never throw for any JSON value and preserve diagnostic shape',
    (filename, value) => {
      const result = queryFromJSONString(filename, JSON.stringify(value));

      expectWellFormedLoadResult(result, filename);
    },
  );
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

describe('queryResultFromJSONString', () => {
  it('should load a valid QueryResult JSON string', () => {
    const queryResult = minimalQueryResult();

    const result = queryResultFromJSONString('result.json', JSON.stringify(queryResult));

    expect(result).toEqual({ success: true, value: queryResult });
  });

  it('should report a json-parsing diagnostic for invalid JSON syntax', () => {
    const result = queryResultFromJSONString('broken-result.json', '');

    expectInvalidSyntaxDiagnostic(result, 'broken-result.json', 'Unexpected end of JSON input');
  });

  it('should report empty hints and non-empty path for a missing nested required property', () => {
    const queryResult = { count: 1, solutions: [{ variables: {} }] };

    const result = queryResultFromJSONString('result.json', JSON.stringify(queryResult));

    expect(result).toEqual({
      success: false,
      diagnostics: [missingPropertyDiagnostic('result.json', 'constraints', ['solutions', 0])],
    });
  });

  it.prop([fc.string(), fc.string()])(
    'should never throw for arbitrary input strings',
    (filename, input) => {
      const result = queryResultFromJSONString(filename, input);

      expectWellFormedLoadResult(result, filename);
    },
  );

  it.prop([fc.string(), fc.jsonValue()])(
    'should never throw for any JSON value and preserve diagnostic shape',
    (filename, value) => {
      const result = queryResultFromJSONString(filename, JSON.stringify(value));

      expectWellFormedLoadResult(result, filename);
    },
  );
});

describe('queryResultFromJSONString diagnostics', () => {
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
