import { stderr, stdout } from 'node:process';
import { stripVTControlCharacters } from 'node:util';

import { afterEach, describe, expect, it } from 'vitest';

import { styleErr, styleOut } from '../style.ts';
import { captureStream, restoreStream, setColorSupport } from './helpers.ts';

const originalStdout = captureStream(stdout);
const originalStderr = captureStream(stderr);

afterEach(() => {
  restoreStream(stdout, originalStdout);
  restoreStream(stderr, originalStderr);
});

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

  it('should apply distinct ANSI codes for correct and error styles when stderr supports color', () => {
    setColorSupport(stderr, true);

    const correctText = styleErr('correct', 'ok');
    const errorText = styleErr('error', 'bad');

    expect(correctText).toBe('\u001B[1m\u001B[32mok\u001B[39m\u001B[22m');
    expect(errorText).toBe('\u001B[1m\u001B[31mbad\u001B[39m\u001B[22m');
  });
});
