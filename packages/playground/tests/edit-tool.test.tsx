import { act, fireEvent, render } from '@testing-library/preact';
import type { JSX } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { EditTool } from '../components/edit-tool.tsx';
import { LiveSystemProvider } from '../hooks/use-live-system.tsx';
import type { LiveSystemModel } from '../models/live-system.ts';
import { createLiveSystem } from './helpers.ts';

function TestEditTool({ model }: { model: LiveSystemModel }): JSX.Element {
  return (
    <LiveSystemProvider model={model}>
      <EditTool />
    </LiveSystemProvider>
  );
}

describe('EditTool rendering and sync', () => {
  it('should show the base system in the editor after mount', () => {
    const model = createLiveSystem();
    const { container } = render(<TestEditTool model={model} />);

    const code = container.querySelector('code')!;
    expect(code.textContent).toContain('Starter System, natural numbers');
  });

  it('should update the editor when the buffer changes outside the editor', async () => {
    const model = createLiveSystem();
    const { container } = render(<TestEditTool model={model} />);

    await act(() => {
      model.editorBuffer.value = baseSystem.replace(
        'Starter System, natural numbers',
        'Outside edit',
      );
    });

    expect(container.querySelector('code')!.textContent).toContain('Outside edit');
  });
});

describe('EditTool input handling', () => {
  it('should update the buffer signal when the user edits the code element', async () => {
    const model = createLiveSystem();
    const { container } = render(<TestEditTool model={model} />);
    const code = container.querySelector('code')!;

    await act(() => {
      code.textContent = 'updated code';
      fireEvent.input(code);
    });

    expect(model.editorBuffer.value).toBe('updated code');
  });

  it('should keep the editor DOM intact when input already matches the buffer', async () => {
    const model = createLiveSystem();
    const { container } = render(<TestEditTool model={model} />);
    const code = container.querySelector('code')!;
    code.textContent = 'same code';
    const editedNode = code.firstChild;

    await act(() => {
      fireEvent.input(code);
    });

    expect(model.editorBuffer.value).toBe('same code');
    expect(code.firstChild).toBe(editedNode);
  });
});

describe('EditTool interactions', () => {
  let originalExecCommand: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
  });

  afterEach(() => {
    globalThis.getSelection()?.removeAllRanges();
    if (originalExecCommand) {
      Object.defineProperty(document, 'execCommand', originalExecCommand);
    } else {
      Reflect.deleteProperty(document, 'execCommand');
    }
    vi.restoreAllMocks();
  });

  it('should insert two spaces when pressing Tab', () => {
    const execCommand = vi.fn();
    Object.defineProperty(document, 'execCommand', {
      value: execCommand,
      configurable: true,
      writable: true,
    });
    const model = createLiveSystem();
    const { container } = render(<TestEditTool model={model} />);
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
    const model = createLiveSystem();
    const { container, unmount } = render(<TestEditTool model={model} />);
    const code = container.querySelector('code')!;
    const before = code.textContent;

    await act(() => {
      unmount();
    });

    await act(() => {
      model.editorBuffer.value = 'after unmount';
    });

    expect(code.textContent).toBe(before);
  });
});
