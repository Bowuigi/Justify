import { fc } from '@fast-check/vitest';
import type { DerivationTerm, Query, QueryResultSolution } from '@justify/core';
import { emptyConstraints, makeQuery } from '@justify/test-utils/builders.ts';
import { type Model, useModel } from '@preact/signals';
import { type RenderResult, render, renderHook } from '@testing-library/preact';
import { type ComponentChildren, createElement } from 'preact';
import { vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { LiveSystemProvider } from '../hooks/use-live-system.tsx';
import { type LiveSystemModel, LiveSystemModelClass } from '../models/live-system.ts';

export const whitespaceArb: fc.Arbitrary<string> = fc.string({
  unit: fc.constantFrom(' ', '\t', '\n', '\r'),
});

export function changeDescription(source: string, description: string): string {
  return source.replace(/^description: .*$/m, `description: ${description}`);
}

export function createQuery(overrides: Partial<Query> = {}): Query {
  return makeQuery({
    relation: 'add',
    variables: { x: 'x', y: 'y', z: 'z' },
    args: [
      { is: 'ref', to: 'x' },
      { is: 'ref', to: 'y' },
      { is: 'ref', to: 'z' },
    ],
    ...overrides,
  });
}

export function createSolution(
  variables: Record<string, DerivationTerm> = {},
  overrides: Partial<Omit<QueryResultSolution, 'variables'>> = {},
): QueryResultSolution {
  return {
    variables,
    constraints: emptyConstraints(),
    ...overrides,
  };
}

export function createLiveSystem(initial: string = baseSystem): Model<LiveSystemModel> {
  const { result } = renderHook(() => useModel(() => new LiveSystemModelClass(initial)));
  return result.current;
}

export function renderWithLiveSystem(
  ui: ComponentChildren,
  source: string | Model<LiveSystemModel> = baseSystem,
): RenderResult & { live: Model<LiveSystemModel> } {
  const live = typeof source === 'string' ? createLiveSystem(source) : source;
  const rendered = render(createElement(LiveSystemProvider, { model: live, children: ui }));
  return { ...rendered, live };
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
