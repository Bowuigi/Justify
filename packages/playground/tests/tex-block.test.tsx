import { act } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { TexBlock } from '../components/tex-block.tsx';
import { changeDescription, renderWithLiveSystem } from './helpers.ts';

describe('TexBlock', () => {
  it('should render a display-mode KaTeX element without errors', () => {
    const { container } = renderWithLiveSystem(<TexBlock expression={String.raw`\jrrsAdd`} />);

    expect(container.querySelector('.katex-display')).toBeInTheDocument();
    expect(container).toHaveNoKatexErrors();
  });

  it('should disallow untrusted KaTeX commands', () => {
    const { container } = renderWithLiveSystem(
      <TexBlock expression={String.raw`\href{https://example.com}{link}`} />,
    );

    expect(container.querySelector('a')).not.toBeInTheDocument();
  });

  it('should re-render when the live system texPreamble updates', async () => {
    vi.useFakeTimers();
    const { container, live } = renderWithLiveSystem(
      <TexBlock expression={String.raw`\jyDescription`} />,
    );

    expect(container).toHaveTextContent('Starter');
    expect(container).toHaveNoKatexErrors();

    await act(() => {
      live.editorBuffer.value = changeDescription(baseSystem, 'UpdatedDescription');
      vi.advanceTimersByTime(300);
    });

    expect(container).toHaveTextContent('UpdatedDescription');
    expect(container).toHaveNoKatexErrors();
  });
});
