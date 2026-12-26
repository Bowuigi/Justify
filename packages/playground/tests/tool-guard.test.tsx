import { type Model, useModel } from '@preact/signals';
import { render, renderHook, screen } from '@testing-library/preact';
import type { JSX } from 'preact/jsx-runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { ToolGuard } from '../components/tool-guard.tsx';
import { LiveSystemProvider } from '../hooks/use-live-system.tsx';
import { LiveSystemModelClass, type LiveSystemModel } from '../models/live-system.ts';

function create(initial: string = baseSystem): Model<LiveSystemModel> {
  const { result } = renderHook(() => useModel(() => new LiveSystemModelClass(initial)));
  return result.current;
}

function Guarded({ model }: { model: LiveSystemModel }): JSX.Element {
  return (
    <LiveSystemProvider model={model}>
      <ToolGuard>
        <p>Tool content</p>
      </ToolGuard>
    </LiveSystemProvider>
  );
}

describe('ToolGuard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('should show the tool children without a Stale badge when the system is current', () => {
    const live = create(baseSystem);

    render(<Guarded model={live} />);

    expect(screen.getByText('Tool content')).not.toBeNull();
    expect(screen.queryByText('Stale')).toBeNull();
  });

  it('should show both children and the Stale badge when the system is stale', () => {
    const live = create(baseSystem);
    live.editorBuffer.value = baseSystem.replace('add x y z', 'add x y z w');

    render(<Guarded model={live} />);

    expect(screen.getByText('Tool content')).not.toBeNull();
    expect(screen.getByText('Stale').classList.contains('badge-warning')).toBe(true);
  });
});
