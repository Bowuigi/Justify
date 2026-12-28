import 'vitest';

declare module 'vitest' {
  interface Matchers<R, T> {
    toDefineTeXCommand: (command: string, arity: number, body?: string) => R;
  }
}
