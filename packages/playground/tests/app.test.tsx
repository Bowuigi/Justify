import { act, fireEvent, screen } from '@testing-library/preact';
import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { BUFFER_KEY } from '../hooks/use-editor-persistence.ts';

async function mountApp(): Promise<void> {
  await act(async () => {
    await import('../index.tsx');
  });
}

function optionByValue(select: HTMLSelectElement, value: string): HTMLOptionElement {
  const option = [...select.options].find(item => item.value === value);
  if (!option) {
    throw new Error(`Missing option with value ${value}`);
  }
  return option;
}

function noop(): void {
  // Intentional empty handler for MediaQueryList test double.
}

function stubMatchMedia(): void {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: noop,
        removeEventListener: noop,
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  );
}

function resetAppDom(): void {
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  stubMatchMedia();
  vi.resetModules();
}

function teardownAppDom(): void {
  const app = document.querySelector('#app');
  if (app) render(null, app);
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.resetModules();
  document.body.innerHTML = '';
}

describe('App mount and layouts', () => {
  beforeEach(resetAppDom);
  afterEach(teardownAppDom);

  it('should mount into #app with the side by side layout and persist the buffer', async () => {
    await mountApp();

    const [layoutSelect, leftTool, rightTool] = screen.getAllByRole<HTMLSelectElement>('combobox');
    expect(layoutSelect!.value).toBe('sideBySide');
    expect(leftTool!.value).toBe('edit');
    expect(rightTool!.value).toBe('preview');
    expect(localStorage.getItem(BUFFER_KEY)).toBe(baseSystem);
  });

  it('should switch layouts, apply pane span classes, and reset used tools', async () => {
    await mountApp();
    const [layoutSelect] = screen.getAllByRole<HTMLSelectElement>('combobox');

    await act(() => {
      fireEvent.change(layoutSelect!, { target: { value: 'mainStack' } });
    });

    const [, editSelect, previewSelect, trySelect] =
      screen.getAllByRole<HTMLSelectElement>('combobox');
    expect(layoutSelect!.value).toBe('mainStack');
    expect(editSelect!.value).toBe('edit');
    expect(previewSelect!.value).toBe('preview');
    expect(trySelect!.value).toBe('try');

    const editCard = editSelect!.closest('.card')!;
    const previewCard = previewSelect!.closest('.card')!;
    expect(editCard.classList.contains('row-span-2')).toBe(true);
    expect(previewCard.classList.contains('row-span-2')).toBe(false);
    expect(previewCard.className).toBe(
      'card bg-base-100 rounded-none h-full min-h-0 flex flex-col overflow-hidden ',
    );
  });
});

describe('App pane tool selection', () => {
  beforeEach(resetAppDom);
  afterEach(teardownAppDom);

  it('should disable tools already active in another pane', async () => {
    await mountApp();

    const [, leftTool, rightTool] = screen.getAllByRole<HTMLSelectElement>('combobox');

    expect(optionByValue(leftTool!, 'edit').disabled).toBe(false);
    expect(optionByValue(leftTool!, 'preview').disabled).toBe(true);
    expect(optionByValue(leftTool!, 'try').disabled).toBe(false);
    expect(optionByValue(rightTool!, 'edit').disabled).toBe(true);
    expect(optionByValue(rightTool!, 'preview').disabled).toBe(false);
  });

  it('should release the old tool and reserve the new tool when switching a pane', async () => {
    await mountApp();
    const [, leftTool, rightTool] = screen.getAllByRole<HTMLSelectElement>('combobox');

    await act(() => {
      fireEvent.change(rightTool!, { target: { value: 'none' } });
    });

    expect(leftTool!.value).toBe('edit');
    expect(rightTool!.value).toBe('none');
    expect(screen.getByText('No tool selected')).not.toBeNull();
    expect(optionByValue(leftTool!, 'preview').disabled).toBe(false);
    expect(optionByValue(leftTool!, 'none').disabled).toBe(true);
  });

  it('should keep the current tool when selecting a tool already used by another pane', async () => {
    await mountApp();
    const [, leftTool] = screen.getAllByRole<HTMLSelectElement>('combobox');
    const leftCard = leftTool!.closest('.card')!;

    await act(() => {
      fireEvent.change(leftTool!, { target: { value: 'preview' } });
    });

    expect(leftCard.querySelector('code.language-markdown')).not.toBeNull();
    expect(screen.getAllByTestId('preview-tool')).toHaveLength(1);
  });
});

describe('App same-tool reselection', () => {
  beforeEach(resetAppDom);
  afterEach(teardownAppDom);

  it('should keep the current tool when re-selecting the same tool', async () => {
    await mountApp();
    const [, leftTool] = screen.getAllByRole<HTMLSelectElement>('combobox');

    await act(() => {
      fireEvent.change(leftTool!, { target: { value: 'edit' } });
    });

    expect(leftTool!.value).toBe('edit');
  });
});
