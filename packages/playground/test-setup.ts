import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/preact';
import { afterEach, expect, vi } from 'vitest';

declare module 'vitest' {
  interface Matchers<R, T> {
    toHaveNoKatexErrors: () => R;
  }
}

expect.extend({
  toHaveNoKatexErrors(received: ParentNode) {
    const errors = [...received.querySelectorAll('.katex-error')];
    const pass = errors.length === 0;
    const details = errors.map(el => el.getAttribute('title') ?? el.textContent).join('; ');

    return {
      pass,
      message: () =>
        this.isNot
          ? `Expected element to contain at least one KaTeX error (.katex-error), but found none.`
          : `Expected element to have no KaTeX errors, but found ${errors.length}: ${details}`,
    };
  },
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});
