import type { Diagnostic } from '@justify/core';
import { expect } from 'vitest';

function diagnosticsMatch(
  equals: (a: unknown, b: unknown) => boolean,
  received: ReadonlyArray<Diagnostic>,
  expected: ReadonlyArray<Partial<Diagnostic>>,
): boolean {
  if (received.length !== expected.length) {
    return false;
  }

  for (const [index, expectedItem] of expected.entries()) {
    if (!equals(received[index], expect.objectContaining(expectedItem))) {
      return false;
    }
  }
  return true;
}

expect.extend({
  toMatchDiagnostics(
    received: ReadonlyArray<Diagnostic>,
    expected: ReadonlyArray<Partial<Diagnostic>>,
  ) {
    const pass = diagnosticsMatch(this.equals, received, expected);
    return {
      pass,
      message: () => {
        const diff = this.utils.printDiffOrStringify(expected, received) ?? '';
        if (this.isNot) {
          return `Expected diagnostics not to match.\n${diff}`;
        }
        return `Expected diagnostics to match.\n${diff}`;
      },
    };
  },
});
