import { fc, it as fcIt } from '@fast-check/vitest';
import type * as Inferencer from '@justify/inferencer';
import { useModel } from '@preact/signals';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/preact';
import type { JSX } from 'preact/jsx-runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { TryTool } from '../components/try-tool.tsx';
import { LiveSystemProvider } from '../hooks/use-live-system.tsx';
import { LiveSystemModelClass, type LiveSystemModel } from '../models/live-system.ts';

const performed = vi.hoisted(() => ({ performQuery: vi.fn() }));

vi.mock('@justify/inferencer', async importOriginal => {
  const actual = await importOriginal<typeof Inferencer>();
  return {
    ...actual,
    performQuery: performed.performQuery,
  };
});

const validQuery = {
  variables: { x: 'x', y: 'y', z: 'z' },
  literals: {},
  max_results: 1,
  relation: 'add',
  args: [
    { is: 'ref', to: 'x' },
    { is: 'ref', to: 'y' },
    { is: 'ref', to: 'z' },
  ],
};

const validQueryText = JSON.stringify(validQuery);
const zeroMaxResultsQueryText = JSON.stringify({ ...validQuery, max_results: 0 });
const zeroCon = { is: 'con', from: 'number', tag: 'zero', args: [] };
const solutionWithBinding = {
  variables: { x: zeroCon },
  constraints: { neq: [], not_con: [] },
  derivation: undefined,
};

function create(source: string = baseSystem): LiveSystemModel {
  const { result } = renderHook(() => useModel(() => new LiveSystemModelClass(source)));
  return result.current;
}

function Tool({ model }: { model: LiveSystemModel }): JSX.Element {
  return (
    <LiveSystemProvider model={model}>
      <TryTool />
    </LiveSystemProvider>
  );
}

function mount(source: string = baseSystem): {
  model: LiveSystemModel;
  container: Element;
} {
  const model = create(source);
  const { container } = render(<Tool model={model} />);
  return { model, container };
}

function queryInput(): HTMLTextAreaElement {
  return screen.getByRole('textbox');
}

function clearButton(): HTMLButtonElement {
  return screen.getByRole('button', { name: /Clear/i });
}

function typeQuery(text: string): void {
  fireEvent.input(queryInput(), { target: { value: text } });
}

function resetTryTool(): void {
  vi.useFakeTimers();
  performed.performQuery.mockReset();
  performed.performQuery.mockReturnValue([solutionWithBinding]);
}

describe('TryTool empty and clearing', () => {
  beforeEach(resetTryTool);

  it('should start with an empty textarea, disabled Clear button, and no fatal error', () => {
    const { container } = mount();

    expect(queryInput().value).toBe('');
    expect(clearButton().disabled).toBe(true);
    expect(screen.getByText(/Enter a Query to get started/)).not.toBeNull();
    expect(screen.queryByText('Previous result')).toBeNull();
    expect(container.querySelector('.bg-error')).toBeNull();
  });

  it('should clear the query and disable Clear when clicking Clear', () => {
    mount();
    typeQuery(validQueryText);
    expect(clearButton().disabled).toBe(false);

    fireEvent.click(clearButton());

    expect(queryInput().value).toBe('');
    expect(clearButton().disabled).toBe(true);
    expect(screen.getByText(/Enter a Query to get started/)).not.toBeNull();
  });

  it('should forget the previous result after clicking Clear', () => {
    mount();
    typeQuery(validQueryText);
    fireEvent.click(clearButton());

    typeQuery('{ not json');

    expect(screen.queryByText('Previous result')).toBeNull();
    expect(screen.queryAllByTestId('try-solution')).toHaveLength(0);
  });

  it('should forget the previous result when the user empties the textarea', () => {
    mount();
    typeQuery(validQueryText);
    typeQuery('');
    typeQuery('{ not json');

    expect(screen.queryByText('Previous result')).toBeNull();
    expect(screen.queryAllByTestId('try-solution')).toHaveLength(0);
  });
});

describe('TryTool validation and execution', () => {
  beforeEach(resetTryTool);

  it('should show a JSON parsing diagnostic without calling the inferencer', () => {
    mount();

    typeQuery('{ not json');

    expect(screen.getByText(/JSON parsing/i)).not.toBeNull();
    expect(clearButton().disabled).toBe(false);
    expect(performed.performQuery).not.toHaveBeenCalled();
    expect(screen.queryByText('Previous result')).toBeNull();
  });

  it('should show a validator diagnostic without calling the inferencer', () => {
    mount();

    typeQuery(JSON.stringify({ ...validQuery, relation: 'no_such_relation' }));

    expect(screen.getByText(/Validator/i)).not.toBeNull();
    expect(performed.performQuery).not.toHaveBeenCalled();
  });

  it('should invoke performQuery with the parsed query and verified system', () => {
    mount();

    typeQuery(validQueryText);

    expect(performed.performQuery).toHaveBeenCalledTimes(1);
    expect(performed.performQuery).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Starter System, natural numbers' }),
      validQuery,
    );
  });

  it('should re-run the current query when a newly verified system arrives', async () => {
    const { model } = mount();
    typeQuery(validQueryText);

    await act(() => {
      model.editorBuffer.value = baseSystem.replace(
        'Starter System, natural numbers',
        'Changed System',
      );
      vi.advanceTimersByTime(300);
    });

    expect(performed.performQuery).toHaveBeenCalledTimes(2);
  });
});

describe('TryTool solution rendering', () => {
  beforeEach(resetTryTool);

  it('should number solutions starting at 1 in inferencer order', () => {
    performed.performQuery.mockReturnValue([solutionWithBinding, solutionWithBinding]);
    mount();

    typeQuery(validQueryText);

    expect(screen.getAllByTestId('try-solution')).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 2, name: 'Solution N° 1:' })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Solution N° 2:' })).not.toBeNull();
  });

  it('should render binding separators and place bindings before the derivation tree', () => {
    const derivation = {
      relation: 'add',
      rule: 'base',
      args: [zeroCon, zeroCon, zeroCon],
      premises: [],
    };
    performed.performQuery.mockReturnValue([{ ...solutionWithBinding, derivation }]);
    const { container } = mount();

    typeQuery(validQueryText);

    const solution = screen.getByTestId('try-solution');
    const text = solution.textContent;
    const bindingRow = screen.getByText('x', { selector: 'span.font-semibold' }).parentElement!;
    const separators = [...bindingRow.childNodes]
      .filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent);
    expect(separators).toEqual([' / ', ' = ']);
    expect(text.indexOf('Bindings')).toBeLessThan(text.indexOf('Derivation'));
    expect(screen.queryByText('Previous result')).toBeNull();
    expect(container.querySelector('.katex-error')).toBeNull();
  });

  it('should omit Bindings and Constraints when a solution has none', () => {
    performed.performQuery.mockReturnValue([
      { variables: {}, constraints: { neq: [], not_con: [] }, derivation: undefined },
    ]);
    mount();

    typeQuery(validQueryText);

    expect(screen.queryByRole('heading', { level: 3, name: 'Bindings' })).toBeNull();
    expect(screen.queryByRole('heading', { level: 3, name: 'Constraints' })).toBeNull();
  });
});

describe('TryTool constraints', () => {
  beforeEach(resetTryTool);

  it('should show neq constraints and unbound variables with separators', () => {
    performed.performQuery.mockReturnValue([
      {
        variables: {},
        constraints: {
          neq: [
            {
              a: zeroCon,
              b: {
                is: 'con',
                from: 'number',
                tag: 'succ',
                args: [{ is: 'var', id: 'x', counter: 0 }],
              },
            },
          ],
          not_con: [],
        },
      },
    ]);
    const { container } = mount();

    typeQuery(validQueryText);

    const text = screen.getByTestId('try-solution').textContent;
    expect(text).toContain('x / ');
    expect(text).toContain('unbound');
    expect(text.indexOf('Constraints')).toBeLessThan(text.indexOf('≠'));
    expect(container.querySelectorAll('.katex')).toHaveLength(3);
  });
});

describe('TryTool mixed constraints', () => {
  beforeEach(resetTryTool);

  it('should render both neq and not_con constraints together', () => {
    performed.performQuery.mockReturnValue([
      {
        variables: {},
        constraints: {
          neq: [{ a: { is: 'var', id: 'x', counter: 0 }, b: { is: 'var', id: 'y', counter: 0 } }],
          not_con: [{ from: 'number', tag: 'zero', term: { is: 'var', id: 'z', counter: 0 } }],
        },
      },
    ]);
    mount();

    typeQuery(validQueryText);

    const text = screen.getByTestId('try-solution').textContent;
    expect(text).toContain('≠');
    expect(text).toContain('is not the constructor');
    expect(text).toContain('number/zero');
  });
});

describe('TryTool outcomes and error retention', () => {
  beforeEach(resetTryTool);

  it('should replace the previous result with No solutions when a query returns none', () => {
    mount();
    typeQuery(validQueryText);

    performed.performQuery.mockReturnValue([]);
    typeQuery(zeroMaxResultsQueryText);

    expect(screen.queryAllByTestId('try-solution')).toHaveLength(0);
    expect(screen.getByText(/No solutions/i)).not.toBeNull();
    expect(screen.queryByText('Previous result')).toBeNull();
    expect(clearButton().disabled).toBe(false);
  });

  it('should keep the last successful result and show Previous result on invalid query', () => {
    mount();
    typeQuery(validQueryText);

    typeQuery(JSON.stringify({ ...validQuery, relation: 'no_such_relation' }));

    expect(screen.getByText('Previous result')).not.toBeNull();
    expect(screen.getAllByTestId('try-solution')).toHaveLength(1);
    expect(performed.performQuery).toHaveBeenCalledTimes(1);
  });

  it('should show fatal error text and keep the last successful result', () => {
    mount();
    typeQuery(validQueryText);

    performed.performQuery.mockReturnValue('Fatal error on execution (Error): boom');
    typeQuery(zeroMaxResultsQueryText);

    expect(screen.getByText(/boom/i).closest('.bg-error')).not.toBeNull();
    expect(screen.getAllByTestId('try-solution')).toHaveLength(1);
  });

  fcIt.prop([fc.string({ unit: fc.constantFrom(' ', '\t', '\n', '\r') })])(
    'should stay empty for any whitespace-only input',
    whitespace => {
      mount();

      typeQuery(whitespace);

      expect(screen.getByText(/Enter a Query to get started/)).not.toBeNull();
      expect(performed.performQuery).not.toHaveBeenCalled();
    },
  );
});
