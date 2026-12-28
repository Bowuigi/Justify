import { renderHook } from '@testing-library/preact';
import type { ComponentChildren, JSX } from 'preact';
import { describe, expect, it } from 'vitest';

import { LiveSystemProvider, useLiveSystem } from '../hooks/use-live-system.tsx';
import { createLiveSystem } from './helpers.ts';

describe('useLiveSystem', () => {
  it('should return the provided model inside LiveSystemProvider', () => {
    const model = createLiveSystem();
    const wrapper = ({ children }: { children?: ComponentChildren }): JSX.Element => (
      <LiveSystemProvider model={model}>{children}</LiveSystemProvider>
    );

    const { result } = renderHook(() => useLiveSystem(), { wrapper });

    expect(result.current).toBe(model);
  });

  it('should throw when called outside LiveSystemProvider', () => {
    expect(() => renderHook(() => useLiveSystem())).toThrow(
      'useLiveSystem-dependent components must be rendered inside a LiveSystemProvider.',
    );
  });
});
