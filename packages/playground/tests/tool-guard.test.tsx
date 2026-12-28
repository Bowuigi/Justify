import { screen } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { ToolGuard } from '../components/tool-guard.tsx';
import { createLiveSystem, renderWithLiveSystem } from './helpers.ts';

describe('ToolGuard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('should show the tool children without a Stale badge when the system is current', () => {
    renderWithLiveSystem(
      <ToolGuard>
        <p>Tool content</p>
      </ToolGuard>,
    );

    expect(screen.getByText('Tool content')).toBeInTheDocument();
    expect(screen.queryByText('Stale')).not.toBeInTheDocument();
  });

  it('should show both children and the Stale badge when the system is stale', () => {
    const live = createLiveSystem(baseSystem);
    live.editorBuffer.value = baseSystem.replace('add x y z', 'add x y z w');

    renderWithLiveSystem(
      <ToolGuard>
        <p>Tool content</p>
      </ToolGuard>,
      live,
    );

    expect(screen.getByText('Tool content')).toBeInTheDocument();
    expect(screen.getByText('Stale')).toHaveClass('badge-warning');
  });
});
