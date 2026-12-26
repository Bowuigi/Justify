import { useModel } from '@preact/signals';
import { renderHook } from '@testing-library/preact';
import type { ComponentChildren, JSX } from 'preact';
import { describe, expect, it } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { LiveSystemProvider, useLiveSystem } from '../hooks/use-live-system.tsx';
import { LiveSystemModelClass } from '../models/live-system.ts';

describe('useLiveSystem', () => {
  it('should return the provided model inside LiveSystemProvider', () => {
    const { result: modelResult } = renderHook(() =>
      useModel(() => new LiveSystemModelClass(baseSystem)),
    );
    const wrapper = ({ children }: { children?: ComponentChildren }): JSX.Element => (
      <LiveSystemProvider model={modelResult.current}>{children}</LiveSystemProvider>
    );

    const { result } = renderHook(() => useLiveSystem(), { wrapper });

    expect(result.current).toBe(modelResult.current);
  });

  it('should throw when called outside LiveSystemProvider', () => {
    expect(() => renderHook(() => useLiveSystem())).toThrow(
      'useLiveSystem-dependent components must be rendered inside a LiveSystemProvider.',
    );
  });
});
