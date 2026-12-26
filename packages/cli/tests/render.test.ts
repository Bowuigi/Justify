import process from 'node:process';
import { stripVTControlCharacters } from 'node:util';

import { fc, it } from '@fast-check/vitest';
import type { Diagnostic } from '@justify/core';
import { afterEach, describe, expect, vi } from 'vitest';

import {
  renderDiagnostic,
  renderReadError,
  renderUsageError,
  reportDiagnostics,
} from '../render.ts';
import { captureStream, restoreStream, setColorSupport } from './helpers.ts';

const originalStderr = captureStream(process.stderr);

function makeDiagnostic(overrides: Partial<Diagnostic>): Diagnostic {
  return {
    source: 'default.json',
    origin: 'validator',
    message: [],
    hints: [],
    relatedLocations: [],
    ...overrides,
  };
}

afterEach(() => {
  restoreStream(process.stderr, originalStderr);
  vi.restoreAllMocks();
});

describe('renderDiagnostic', () => {
  it('should render source, rich message, related locations, and hints', () => {
    const diagnostic = makeDiagnostic({
      source: 'nat/system.json',
      message: [
        'Expected ',
        { style: 'correct', text: 'number' },
        ', got ',
        { style: 'error', text: 'bool' },
      ],
      relatedLocations: [
        { label: 'at', location: { is: 'path', path: ['relations', 'equal', 0] } },
        { label: 'in', location: { is: 'line-span', start: 3, end: 7 } },
      ],
      hints: [
        ['Declare ', { style: 'correct', text: 'bool' }, ' under syntax.'],
        ['Check ', { style: 'error', text: 'typo' }, '.'],
      ],
    });

    const output = stripVTControlCharacters(renderDiagnostic(diagnostic));

    expect(output).toBe(
      [
        'nat/system.json: Expected number, got bool',
        '  at /relations/equal/0',
        '  in lines 3-7',
        '  Declare bool under syntax.',
        '  Check typo.',
      ].join('\n'),
    );
  });

  it('should render only the header line when locations and hints are empty', () => {
    const diagnostic = makeDiagnostic({
      source: 'query.json',
      message: ['Unknown relation'],
    });

    const output = stripVTControlCharacters(renderDiagnostic(diagnostic));

    expect(output).toBe('query.json: Unknown relation');
  });
});

describe('renderDiagnostic styling and properties', () => {
  it('should apply ANSI styles to source, highlights, paths, and line numbers', () => {
    setColorSupport(process.stderr, true);
    const diagnostic = makeDiagnostic({
      source: 'sys.json',
      message: [{ style: 'correct', text: 'nat' }, ' vs ', { style: 'error', text: 'bool' }],
      relatedLocations: [
        { label: 'at', location: { is: 'path', path: ['a', 'b'] } },
        { label: 'in', location: { is: 'line-span', start: 2, end: 5 } },
      ],
    });

    const output = renderDiagnostic(diagnostic);

    expect(output).toBe(
      [
        '\u001B[33msys.json\u001B[39m: \u001B[1m\u001B[32mnat\u001B[39m\u001B[22m vs \u001B[1m\u001B[31mbool\u001B[39m\u001B[22m',
        '  at \u001B[33m/a/b\u001B[39m',
        '  in lines \u001B[33m2\u001B[39m-\u001B[33m5\u001B[39m',
      ].join('\n'),
    );
  });

  it.prop([fc.string(), fc.array(fc.string()), fc.nat(), fc.nat()])(
    'should preserve source, message fragments, and line span numbers',
    (source, messageParts, start, end) => {
      const diagnostic = makeDiagnostic({
        source,
        message: messageParts,
        relatedLocations: [{ label: 'at', location: { is: 'line-span', start, end } }],
      });

      const output = stripVTControlCharacters(renderDiagnostic(diagnostic));
      const expected = stripVTControlCharacters(
        `${source}: ${messageParts.join('')}\n  at lines ${start}-${end}`,
      );

      expect(output).toBe(expected);
    },
  );
});

describe('reportDiagnostics', () => {
  it('should write nothing and return false when diagnostics are empty', () => {
    const writeSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    const hadDiagnostics = reportDiagnostics([]);

    expect(hadDiagnostics).toBe(false);
    expect(writeSpy).not.toHaveBeenCalled();
  });

  it('should write each rendered diagnostic separated by a blank line and return true', () => {
    const written: Array<string> = [];
    vi.spyOn(process.stderr, 'write').mockImplementation(chunk => {
      written.push(stripVTControlCharacters(String(chunk)));
      return true;
    });
    const first = makeDiagnostic({ source: 'a.json', message: ['First'] });
    const second = makeDiagnostic({ source: 'b.json', message: ['Second'] });

    const hadDiagnostics = reportDiagnostics([first, second]);

    expect(hadDiagnostics).toBe(true);
    expect(written).toEqual(['a.json: First\n\n', 'b.json: Second\n\n']);
  });
});

describe('renderUsageError', () => {
  it('should format the error message and usage line', () => {
    const output = stripVTControlCharacters(
      renderUsageError('No subcommand given.', 'validate <file>'),
    );

    expect(output).toBe('No subcommand given.\nUsage: justify validate <file>');
  });

  it('should style the message as an error when stderr supports color', () => {
    setColorSupport(process.stderr, true);

    const output = renderUsageError('Bad args.', 'infer <sys> <q>');

    expect(output).toBe(
      '\u001B[1m\u001B[31mBad args.\u001B[39m\u001B[22m\nUsage: justify infer <sys> <q>',
    );
  });

  it.prop([fc.string(), fc.string()])(
    'should always include the message and justify usage prefix',
    (message, usage) => {
      const output = stripVTControlCharacters(renderUsageError(message, usage));
      const expected = stripVTControlCharacters(`${message}\nUsage: justify ${usage}`);

      expect(output).toBe(expected);
    },
  );
});

describe('renderReadError', () => {
  it('should format Error instances using name and message', () => {
    const error = new Error('ENOENT: no such file');
    error.name = 'ENOENT';

    const output = stripVTControlCharacters(renderReadError('missing.json', error));

    expect(output).toBe('missing.json, ENOENT: ENOENT: no such file');
  });

  it('should format non-Error thrown values with a fatal error prefix', () => {
    const output = stripVTControlCharacters(renderReadError('bad.json', 'disk full'));

    expect(output).toBe('bad.json, fatal error: disk full');
  });

  it('should handle null and undefined errors without throwing', () => {
    // Function renderReadError uses error?.toString(), so null currently formats as 'fatal error: undefined'.
    const nullOutput = stripVTControlCharacters(renderReadError('a.json', null));
    // Read an absent property to pass an undefined value without triggering unicorn/no-useless-undefined.
    const emptyRecord = {} as { reason: unknown };
    const undefinedOutput = stripVTControlCharacters(renderReadError('b.json', emptyRecord.reason));

    expect(nullOutput).toBe('a.json, fatal error: undefined');
    expect(undefinedOutput).toBe('b.json, fatal error: undefined');
  });

  it('should style filename as path and detail as error when stderr supports color', () => {
    setColorSupport(process.stderr, true);

    const output = renderReadError('missing.json', new TypeError('bad'));

    expect(output).toBe(
      '\u001B[33mmissing.json\u001B[39m, \u001B[1m\u001B[31mTypeError: bad\u001B[39m\u001B[22m',
    );
  });
});
