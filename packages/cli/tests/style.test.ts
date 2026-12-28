import { stderr, stdout } from 'node:process';
import { stripVTControlCharacters } from 'node:util';

import { describe, expect, it } from 'vitest';

import { styleErr, styleOut, type StyleName } from '../style.ts';
import { setColorSupport } from './helpers.ts';

const allStyles: ReadonlyArray<{ name: StyleName; expected: string }> = [
  { name: 'success', expected: '\u001B[1m\u001B[32mtext\u001B[39m\u001B[22m' },
  { name: 'correct', expected: '\u001B[1m\u001B[32mtext\u001B[39m\u001B[22m' },
  { name: 'error', expected: '\u001B[1m\u001B[31mtext\u001B[39m\u001B[22m' },
  { name: 'path', expected: '\u001B[33mtext\u001B[39m' },
  { name: 'lineNumber', expected: '\u001B[33mtext\u001B[39m' },
  { name: 'variable', expected: '\u001B[35mtext\u001B[39m' },
  { name: 'literal', expected: '\u001B[33mtext\u001B[39m' },
  { name: 'constructor', expected: '\u001B[34mtext\u001B[39m' },
  { name: 'rule', expected: '\u001B[32mtext\u001B[39m' },
  { name: 'relation', expected: '\u001B[36mtext\u001B[39m' },
  { name: 'derivation', expected: '\u001B[90mtext\u001B[39m' },
  { name: 'separator', expected: '\u001B[1mtext\u001B[22m' },
];

describe('styleOut', () => {
  it('should wrap text in bold green ANSI codes when stdout supports color', () => {
    setColorSupport(stdout, true);
    setColorSupport(stderr, false);

    const output = styleOut('success', 'All good!');

    expect(output).toBe('\u001B[1m\u001B[32mAll good!\u001B[39m\u001B[22m');
    expect(stripVTControlCharacters(output)).toBe('All good!');
  });

  it('should return plain text when stdout does not support color even if stderr does', () => {
    setColorSupport(stdout, false);
    setColorSupport(stderr, true);

    const output = styleOut('success', 'All good!');

    expect(output).toBe('All good!');
  });

  it.for(allStyles)('should apply the expected ANSI codes for $name', ({ name, expected }) => {
    setColorSupport(stdout, true);

    const output = styleOut(name, 'text');

    expect(output).toBe(expected);
    expect(stripVTControlCharacters(output)).toBe('text');
  });
});

describe('styleErr', () => {
  it('should wrap text in bold red ANSI codes when stderr supports color even if stdout does not', () => {
    setColorSupport(stdout, false);
    setColorSupport(stderr, true);

    const output = styleErr('error', 'Failed');

    expect(output).toBe('\u001B[1m\u001B[31mFailed\u001B[39m\u001B[22m');
    expect(stripVTControlCharacters(output)).toBe('Failed');
  });

  it('should return plain text when stderr does not support color even if stdout does', () => {
    setColorSupport(stdout, true);
    setColorSupport(stderr, false);

    const output = styleErr('error', 'Failed');

    expect(output).toBe('Failed');
  });

  it.for(allStyles)('should apply the expected ANSI codes for $name', ({ name, expected }) => {
    setColorSupport(stderr, true);

    const output = styleErr(name, 'text');

    expect(output).toBe(expected);
    expect(stripVTControlCharacters(output)).toBe('text');
  });
});
