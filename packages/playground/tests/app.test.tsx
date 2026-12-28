import { act, fireEvent, screen } from '@testing-library/preact';
import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { BUFFER_KEY } from '../hooks/use-editor-persistence.ts';
import { stubMatchMedia } from './helpers.ts';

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

function resetAppDom(): void {
  document.body.innerHTML = '<div id="app"></div>';
  stubMatchMedia();
  vi.resetModules();
}

function teardownAppDom(): void {
  const app = document.querySelector('#app');
  if (app) render(null, app);
  vi.resetModules();
  document.body.innerHTML = '';
}

beforeEach(resetAppDom);
afterEach(teardownAppDom);

describe('App mount and layouts', () => {
  it('should mount into #app with the side by side layout and persist the buffer', async () => {
    await mountApp();

    const [layoutSelect, leftTool, rightTool] = screen.getAllByRole<HTMLSelectElement>('combobox');
    expect(layoutSelect!).toHaveValue('sideBySide');
    expect(leftTool!).toHaveValue('edit');
    expect(rightTool!).toHaveValue('preview');
    expect(localStorage.getItem(BUFFER_KEY)).toBe(baseSystem);
  });

  it('should switch to mainStack layout and reset used tools', async () => {
    await mountApp();
    const [layoutSelect] = screen.getAllByRole<HTMLSelectElement>('combobox');

    await act(() => {
      fireEvent.change(layoutSelect!, { target: { value: 'mainStack' } });
    });

    const [, editSelect, previewSelect, trySelect] =
      screen.getAllByRole<HTMLSelectElement>('combobox');
    expect(layoutSelect!).toHaveValue('mainStack');
    expect(editSelect!).toHaveValue('edit');
    expect(previewSelect!).toHaveValue('preview');
    expect(trySelect!).toHaveValue('try');

    const editCard = editSelect!.closest('.card')!;
    const previewCard = previewSelect!.closest('.card')!;
    expect(editCard).toHaveClass('row-span-2');
    expect(previewCard).not.toHaveClass('row-span-2');
  });

  it.for([
    { layout: 'single', expectedTools: ['edit'] },
    { layout: 'stacked', expectedTools: ['edit', 'validate'] },
    { layout: 'grid', expectedTools: ['edit', 'preview', 'validate', 'try'] },
  ] as const)(
    'should render the $layout layout with expected pane tools',
    async ({ layout, expectedTools }) => {
      await mountApp();
      const [layoutSelect] = screen.getAllByRole<HTMLSelectElement>('combobox');

      await act(() => {
        fireEvent.change(layoutSelect!, { target: { value: layout } });
      });

      const [, ...paneSelects] = screen.getAllByRole<HTMLSelectElement>('combobox');
      expect(layoutSelect!).toHaveValue(layout);
      expect(paneSelects).toHaveLength(expectedTools.length);
      for (const [index, tool] of expectedTools.entries()) {
        expect(paneSelects[index]!).toHaveValue(tool);
      }
    },
  );
});

describe('App pane tool selection', () => {
  it('should disable tools already active in another pane', async () => {
    await mountApp();

    const [, leftTool, rightTool] = screen.getAllByRole<HTMLSelectElement>('combobox');

    expect(optionByValue(leftTool!, 'edit')).toBeEnabled();
    expect(optionByValue(leftTool!, 'preview')).toBeDisabled();
    expect(optionByValue(leftTool!, 'try')).toBeEnabled();
    expect(optionByValue(rightTool!, 'edit')).toBeDisabled();
    expect(optionByValue(rightTool!, 'preview')).toBeEnabled();
  });

  it('should release the old tool and reserve the new tool when switching a pane', async () => {
    await mountApp();
    const [, leftTool, rightTool] = screen.getAllByRole<HTMLSelectElement>('combobox');

    await act(() => {
      fireEvent.change(rightTool!, { target: { value: 'none' } });
    });

    expect(leftTool!).toHaveValue('edit');
    expect(rightTool!).toHaveValue('none');
    expect(screen.getByText('No tool selected')).toBeInTheDocument();
    expect(optionByValue(leftTool!, 'preview')).toBeEnabled();
    expect(optionByValue(leftTool!, 'none')).toBeDisabled();
  });

  it('should keep the current tool when selecting a tool already used by another pane', async () => {
    await mountApp();
    const [, leftTool] = screen.getAllByRole<HTMLSelectElement>('combobox');
    const leftCard = leftTool!.closest('.card')!;

    await act(() => {
      fireEvent.change(leftTool!, { target: { value: 'preview' } });
    });

    expect(leftCard.querySelector('code.language-markdown')).toBeInTheDocument();
    expect(screen.getAllByTestId('preview-tool')).toHaveLength(1);
  });
});

describe('App same-tool reselection', () => {
  it('should keep the current tool when re-selecting the same tool', async () => {
    await mountApp();
    const [, leftTool] = screen.getAllByRole<HTMLSelectElement>('combobox');

    await act(() => {
      fireEvent.change(leftTool!, { target: { value: 'edit' } });
    });

    expect(leftTool!).toHaveValue('edit');
  });
});
