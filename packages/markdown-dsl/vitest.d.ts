import 'vitest';
import type { Diagnostic } from '@justify/core';

type ExpectedDiagnostics = ReadonlyArray<Partial<Diagnostic>>;

declare module 'vitest' {
  interface Matchers<R, T> {
    toMatchDiagnostics: (expected: ExpectedDiagnostics) => R;
  }
}
