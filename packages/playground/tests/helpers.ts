import { type Model, useModel } from '@preact/signals';
import { renderHook } from '@testing-library/preact';
import { vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { type LiveSystemModel, LiveSystemModelClass } from '../models/live-system.ts';

export function createLiveSystem(initial: string = baseSystem): Model<LiveSystemModel> {
  const { result } = renderHook(() => useModel(() => new LiveSystemModelClass(initial)));
  return result.current;
}

function noop(): void {
  // Intentional empty handler for MediaQueryList test double.
}

export function stubMatchMedia(prefersDark = false): void {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: prefersDark && query === '(prefers-color-scheme: dark)',
        media: query,
        onchange: null,
        addEventListener: noop,
        removeEventListener: noop,
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  );
}
