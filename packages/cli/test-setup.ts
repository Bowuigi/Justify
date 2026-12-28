import 'vitest';
import { expect } from 'vitest';

interface CliResultLike {
  exitCode: number | string | null | undefined;
  stdout: string;
  stderr: string;
}

declare module 'vitest' {
  interface Matchers<R, T> {
    toSucceedWithStdout: (expected?: string | RegExp) => R;
    toFailWithStderr: (expected?: string | RegExp) => R;
    toFailWithExactStderr: (expected: string) => R;
    toFailWithUsageError: (expected: string) => R;
  }
}

function matchesExact(actual: string, expected: string | RegExp | undefined): boolean {
  if (expected === undefined) {
    return true;
  }
  return typeof expected === 'string' ? actual === expected : expected.test(actual);
}

function matchesSubstring(actual: string, expected: string | RegExp | undefined): boolean {
  if (expected === undefined) {
    return true;
  }
  return typeof expected === 'string' ? actual.includes(expected) : expected.test(actual);
}

expect.extend({
  toSucceedWithStdout(received: CliResultLike, expected?: string | RegExp) {
    const { isNot, utils } = this;
    const pass =
      received.exitCode === 0 && received.stderr === '' && matchesExact(received.stdout, expected);

    return {
      pass,
      message: () => {
        if (isNot) {
          return `Expected CLI run not to succeed with stdout ${utils.printExpected(expected)}, but received ${utils.printReceived(received)}.`;
        }
        return `Expected CLI run to succeed (exitCode 0, empty stderr) with stdout:\n${utils.printDiffOrStringify(
          received,
          { exitCode: 0, stderr: '', stdout: expected ?? received.stdout },
        )}`;
      },
    };
  },

  toFailWithStderr(received: CliResultLike, expected?: string | RegExp) {
    const { isNot, utils } = this;
    const pass =
      received.exitCode === 1 &&
      received.stdout === '' &&
      matchesSubstring(received.stderr, expected);

    return {
      pass,
      message: () => {
        if (isNot) {
          return `Expected CLI run not to fail with stderr matching ${utils.printExpected(expected)}, but received ${utils.printReceived(received)}.`;
        }
        return `Expected CLI run to fail (exitCode 1, empty stdout) with stderr matching ${utils.printExpected(expected)}, but received:\n${utils.printReceived(received)}`;
      },
    };
  },

  toFailWithExactStderr(received: CliResultLike, expected: string) {
    const { isNot, utils } = this;
    const pass = received.exitCode === 1 && received.stdout === '' && received.stderr === expected;

    return {
      pass,
      message: () => {
        if (isNot) {
          return `Expected CLI run not to fail with exact stderr ${utils.printExpected(expected)}, but received ${utils.printReceived(received)}.`;
        }
        return `Expected CLI run to fail with exact stderr:\n${utils.printDiffOrStringify(
          received,
          {
            exitCode: 1,
            stdout: '',
            stderr: expected,
          },
        )}`;
      },
    };
  },

  toFailWithUsageError(received: CliResultLike, expected: string) {
    const { isNot, utils } = this;
    const expectedStderr = `${expected}\n`;
    const pass =
      received.exitCode === 1 && received.stdout === '' && received.stderr === expectedStderr;

    return {
      pass,
      message: () => {
        if (isNot) {
          return `Expected CLI run not to fail with usage error ${utils.printExpected(expectedStderr)}, but received ${utils.printReceived(received)}.`;
        }
        return `Expected CLI run to fail with usage error:\n${utils.printDiffOrStringify(received, {
          exitCode: 1,
          stdout: '',
          stderr: expectedStderr,
        })}`;
      },
    };
  },
});
