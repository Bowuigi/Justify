import { act, fireEvent } from '@testing-library/preact';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { EditTool } from '../components/edit-tool.tsx';
import { renderWithLiveSystem } from './helpers.ts';

describe('EditTool rendering and sync', () => {
  it('should show the base system in the editor after mount', () => {
    const { container } = renderWithLiveSystem(<EditTool />);

    const code = container.querySelector('code')!;
    expect(code).toHaveTextContent('Starter System, natural numbers');
  });

  it('should update the editor when the buffer changes outside the editor', async () => {
    const { container, live } = renderWithLiveSystem(<EditTool />);

    await act(() => {
      live.editorBuffer.value = baseSystem.replace(
        'Starter System, natural numbers',
        'Outside edit',
      );
    });

    expect(container.querySelector('code')).toHaveTextContent('Outside edit');
  });
});

describe('EditTool input handling', () => {
  it('should update the buffer signal when the user edits the code element', async () => {
    const { container, live } = renderWithLiveSystem(<EditTool />);
    const code = container.querySelector('code')!;

    await act(() => {
      code.textContent = 'updated code';
      fireEvent.input(code);
    });

    expect(live.editorBuffer.value).toBe('updated code');
  });

  it('should keep the editor DOM intact when input already matches the buffer', async () => {
    const { container, live } = renderWithLiveSystem(<EditTool />);
    const code = container.querySelector('code')!;
    code.textContent = 'same code';
    const editedNode = code.firstChild;

    await act(() => {
      fireEvent.input(code);
    });

    expect(live.editorBuffer.value).toBe('same code');
    expect(code.firstChild).toBe(editedNode);
  });
});

describe('EditTool interactions', () => {
  it('should insert two spaces when pressing Tab', () => {
    const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const execCommand = vi.fn();
    Object.defineProperty(document, 'execCommand', {
      value: execCommand,
      configurable: true,
      writable: true,
    });
    onTestFinished(() => {
      globalThis.getSelection()?.removeAllRanges();
      if (originalExecCommand) {
        Object.defineProperty(document, 'execCommand', originalExecCommand);
      } else {
        Reflect.deleteProperty(document, 'execCommand');
      }
    });

    const { container } = renderWithLiveSystem(<EditTool />);
    const code = container.querySelector('code')!;
    const range = document.createRange();
    range.setStart(code, 0);
    range.collapse(true);
    const selection = globalThis.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    fireEvent.keyDown(code, { key: 'Tab' });

    expect(execCommand).toHaveBeenCalledWith('insertHTML', false, '  ');
  });
});

describe('EditTool cleanup', () => {
  it('should stop reacting to buffer changes after unmount', async () => {
    const { container, live, unmount } = renderWithLiveSystem(<EditTool />);
    const code = container.querySelector('code')!;
    const before = code.textContent;

    await act(() => {
      unmount();
    });

    await act(() => {
      live.editorBuffer.value = 'after unmount';
    });

    expect(code.textContent).toBe(before);
  });
});
