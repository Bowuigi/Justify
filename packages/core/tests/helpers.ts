import type { Diagnostic, LoadResult } from '@justify/core';
import { expect } from 'vitest';

export const TEST_SOURCE = '<test>';

export function minimalSystem(): Record<string, unknown> {
  return {
    description: 'Minimal system',
    syntax: {},
    relations: {},
  };
}

export function systemWithInvalidFixity(): Record<string, unknown> {
  return {
    ...minimalSystem(),
    syntax: {
      bool: {
        description: 'Boolean values',
        suggestions: [],
        grammar: [
          {
            id: 'true',
            description: 'True',
            tex_parts: [String.raw`\top`],
            fixity: 'bogus',
            arguments: [],
          },
        ],
      },
    },
  };
}

export function minimalQuery(): Record<string, unknown> {
  return {
    relation: 'equal',
    max_results: 1,
    variables: {},
    literals: {},
    args: [],
  };
}

export function minimalQueryResult(): Record<string, unknown> {
  return {
    count: 0,
    solutions: [],
  };
}

export function queryResultSolution(constraints: unknown): Record<string, unknown> {
  return { count: 1, solutions: [{ variables: {}, constraints }] };
}

export function missingPropertyDiagnostic(
  source: string,
  property: string,
  path: Array<string | number>,
): Diagnostic {
  return {
    origin: 'json-parsing',
    source,
    message: [`missing required property "${property}"`],
    hints: [],
    relatedLocations: [{ label: 'In', location: { is: 'path', path } }],
  };
}

export function expectInvalidSyntaxDiagnostic(
  result: LoadResult<unknown>,
  filename: string,
  expectedMessage: string,
): void {
  expect(result).toEqual({
    success: false,
    diagnostics: [
      {
        origin: 'json-parsing',
        source: filename,
        message: [expect.stringContaining(expectedMessage)],
        hints: [],
        relatedLocations: [],
      },
    ],
  });
}

function expectDiagnosticMetadata(diagnostic: Diagnostic, filename: string): void {
  expect(diagnostic.origin).toBe('json-parsing');
  expect(diagnostic.source).toBe(filename);
  expect(diagnostic.message.length).toBeGreaterThan(0);
  for (const hint of diagnostic.hints) {
    expect(hint[0]).toBe('Did you mean ');
  }
  for (const related of diagnostic.relatedLocations) {
    expect(related.label).toBe('In');
    expect.assert(related.location.is === 'path');
    expect(related.location.path.length).toBeGreaterThan(0);
  }
}

export function expectWellFormedLoadResult(result: LoadResult<unknown>, filename: string): void {
  if (result.success) {
    expect(result.value).toBeTypeOf('object');
    expect(result.value).not.toBeNull();
    expect(Array.isArray(result.value)).toBe(false);
    return;
  }

  expect(result.diagnostics.length).toBeGreaterThan(0);
  for (const diagnostic of result.diagnostics) {
    expectDiagnosticMetadata(diagnostic, filename);
  }
}
