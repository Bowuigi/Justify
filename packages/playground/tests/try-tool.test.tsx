import { it as fcIt } from '@fast-check/vitest';
import type { Derivation, DerivationTerm, Query, QueryResultSolution } from '@justify/core';
import type * as Inferencer from '@justify/inferencer';
import { drvCon, drvVar } from '@justify/test-utils/builders.ts';
import { act, fireEvent, screen } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { TryTool } from '../components/try-tool.tsx';
import { createQuery, createSolution, renderWithLiveSystem, whitespaceArb } from './helpers.ts';

const performed = vi.hoisted(() => ({ performQuery: vi.fn() }));

vi.mock('@justify/inferencer', async importOriginal => {
  const actual = await importOriginal<typeof Inferencer>();
  return {
    ...actual,
    performQuery: performed.performQuery,
  };
});

const validQuery: Query = createQuery();
const validQueryText = JSON.stringify(validQuery);
const zeroMaxResultsQueryText = JSON.stringify(createQuery({ max_results: 0 }));
const zeroCon: DerivationTerm = drvCon('zero', [], 'number');
const solutionWithBinding: QueryResultSolution = createSolution({ x: zeroCon });

function queryInput(): HTMLTextAreaElement {
  return screen.getByRole('textbox');
}

function clearButton(): HTMLButtonElement {
  return screen.getByRole('button', { name: /Clear/i });
}

function typeQuery(text: string): void {
  fireEvent.input(queryInput(), { target: { value: text } });
}

function setupTryTool(): void {
  vi.useFakeTimers();
  performed.performQuery.mockReturnValue([solutionWithBinding]);
}

beforeEach(setupTryTool);

describe('TryTool empty and clearing', () => {
  it('should start with an empty textarea, disabled Clear button, and no fatal error', () => {
    const { container } = renderWithLiveSystem(<TryTool />);

    expect(queryInput()).toHaveValue('');
    expect(clearButton()).toBeDisabled();
    expect(screen.getByText(/Enter a Query to get started/)).toBeInTheDocument();
    expect(screen.queryByText('Previous result')).not.toBeInTheDocument();
    expect(container.querySelector('.bg-error')).not.toBeInTheDocument();
  });

  it('should clear the query and disable Clear when clicking Clear', () => {
    renderWithLiveSystem(<TryTool />);
    typeQuery(validQueryText);
    expect(clearButton()).toBeEnabled();

    fireEvent.click(clearButton());

    expect(queryInput()).toHaveValue('');
    expect(clearButton()).toBeDisabled();
    expect(screen.getByText(/Enter a Query to get started/)).toBeInTheDocument();
  });

  it('should forget the previous result after clicking Clear', () => {
    renderWithLiveSystem(<TryTool />);
    typeQuery(validQueryText);
    fireEvent.click(clearButton());

    typeQuery('{ not json');

    expect(screen.queryByText('Previous result')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('try-solution')).toHaveLength(0);
  });

  it('should forget the previous result when the user empties the textarea', () => {
    renderWithLiveSystem(<TryTool />);
    typeQuery(validQueryText);
    typeQuery('');
    typeQuery('{ not json');

    expect(screen.queryByText('Previous result')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('try-solution')).toHaveLength(0);
  });
});

describe('TryTool validation and execution', () => {
  it('should show a JSON parsing diagnostic without calling the inferencer', () => {
    renderWithLiveSystem(<TryTool />);

    typeQuery('{ not json');

    expect(screen.getByText(/JSON parsing/i)).toBeInTheDocument();
    expect(clearButton()).toBeEnabled();
    expect(performed.performQuery).not.toHaveBeenCalled();
    expect(screen.queryByText('Previous result')).not.toBeInTheDocument();
  });

  it('should show a validator diagnostic without calling the inferencer', () => {
    renderWithLiveSystem(<TryTool />);

    typeQuery(JSON.stringify({ ...validQuery, relation: 'no_such_relation' }));

    expect(screen.getByText(/Validator/i)).toBeInTheDocument();
    expect(performed.performQuery).not.toHaveBeenCalled();
  });

  it('should invoke performQuery with the parsed query and verified system', () => {
    renderWithLiveSystem(<TryTool />);

    typeQuery(validQueryText);

    expect(performed.performQuery).toHaveBeenCalledTimes(1);
    expect(performed.performQuery).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Starter System, natural numbers' }),
      validQuery,
    );
  });

  it('should re-run the current query when a newly verified system arrives', async () => {
    const { live } = renderWithLiveSystem(<TryTool />);
    typeQuery(validQueryText);

    await act(() => {
      live.editorBuffer.value = baseSystem.replace(
        'Starter System, natural numbers',
        'Changed System',
      );
      vi.advanceTimersByTime(300);
    });

    expect(performed.performQuery).toHaveBeenCalledTimes(2);
  });
});

describe('TryTool solution rendering', () => {
  it('should number solutions starting at 1 in inferencer order', () => {
    performed.performQuery.mockReturnValue([solutionWithBinding, solutionWithBinding]);
    renderWithLiveSystem(<TryTool />);

    typeQuery(validQueryText);

    expect(screen.getAllByTestId('try-solution')).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 2, name: 'Solution N° 1:' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Solution N° 2:' })).toBeInTheDocument();
  });

  it('should render binding separators and place bindings before the derivation tree', () => {
    const derivation: Derivation = {
      relation: 'add',
      rule: 'base',
      args: [zeroCon, zeroCon, zeroCon],
      premises: [],
    };
    performed.performQuery.mockReturnValue([createSolution({ x: zeroCon }, { derivation })]);
    const { container } = renderWithLiveSystem(<TryTool />);

    typeQuery(validQueryText);

    const solution = screen.getByTestId('try-solution');
    const text = solution.textContent;
    const bindingRow = screen.getByText('x', { selector: 'span.font-semibold' }).parentElement!;
    const separators = [...bindingRow.childNodes]
      .filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent);
    expect(separators).toEqual([' / ', ' = ']);
    expect(text.indexOf('Bindings')).toBeLessThan(text.indexOf('Derivation'));
    expect(screen.queryByText('Previous result')).not.toBeInTheDocument();
    expect(container).toHaveNoKatexErrors();
  });

  it('should omit Bindings and Constraints when a solution has none', () => {
    performed.performQuery.mockReturnValue([createSolution()]);
    renderWithLiveSystem(<TryTool />);

    typeQuery(validQueryText);

    expect(screen.queryByRole('heading', { level: 3, name: 'Bindings' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { level: 3, name: 'Constraints' }),
    ).not.toBeInTheDocument();
  });
});

describe('TryTool constraints', () => {
  it('should show neq constraints and unbound variables with separators', () => {
    performed.performQuery.mockReturnValue([
      createSolution(
        {},
        {
          constraints: {
            neq: [{ a: zeroCon, b: drvCon('succ', [drvVar('x', 0)], 'number') }],
            not_con: [],
          },
        },
      ),
    ]);
    const { container } = renderWithLiveSystem(<TryTool />);

    typeQuery(validQueryText);

    const text = screen.getByTestId('try-solution').textContent;
    expect(text).toContain('x / ');
    expect(text).toContain('unbound');
    expect(text.indexOf('Constraints')).toBeLessThan(text.indexOf('≠'));
    expect(container.querySelectorAll('.katex')).toHaveLength(3);
  });

  it('should render both neq and not_con constraints together', () => {
    performed.performQuery.mockReturnValue([
      createSolution(
        {},
        {
          constraints: {
            neq: [{ a: drvVar('x', 0), b: drvVar('y', 0) }],
            not_con: [{ from: 'number', tag: 'zero', term: drvVar('z', 0) }],
          },
        },
      ),
    ]);
    renderWithLiveSystem(<TryTool />);

    typeQuery(validQueryText);

    const text = screen.getByTestId('try-solution').textContent;
    expect(text).toContain('≠');
    expect(text).toContain('is not the constructor');
    expect(text).toContain('number/zero');
  });
});

describe('TryTool outcomes and error retention', () => {
  it('should replace the previous result with No solutions when a query returns none', () => {
    renderWithLiveSystem(<TryTool />);
    typeQuery(validQueryText);

    performed.performQuery.mockReturnValue([]);
    typeQuery(zeroMaxResultsQueryText);

    expect(screen.queryAllByTestId('try-solution')).toHaveLength(0);
    expect(screen.getByText(/No solutions/i)).toBeInTheDocument();
    expect(screen.queryByText('Previous result')).not.toBeInTheDocument();
    expect(clearButton()).toBeEnabled();
  });

  it('should keep the last successful result and show Previous result on invalid query', () => {
    renderWithLiveSystem(<TryTool />);
    typeQuery(validQueryText);

    typeQuery(JSON.stringify({ ...validQuery, relation: 'no_such_relation' }));

    expect(screen.getByText('Previous result')).toBeInTheDocument();
    expect(screen.getAllByTestId('try-solution')).toHaveLength(1);
    expect(performed.performQuery).toHaveBeenCalledTimes(1);
  });

  // Suspected bug: `TryTool` hides the `Previous result` label on `fatal` outcomes even though it keeps rendering the old result below the error.
  it('should show fatal error text and keep the last successful result', () => {
    renderWithLiveSystem(<TryTool />);
    typeQuery(validQueryText);

    performed.performQuery.mockReturnValue('Fatal error on execution (Error): boom');
    typeQuery(zeroMaxResultsQueryText);

    expect(screen.getByText(/boom/i).closest('.bg-error')).toBeInTheDocument();
    expect(screen.getAllByTestId('try-solution')).toHaveLength(1);
  });

  it('should show fatal error text without a solution when there is no previous result', () => {
    performed.performQuery.mockReturnValue('Fatal error on execution (Error): boom');
    renderWithLiveSystem(<TryTool />);

    typeQuery(validQueryText);

    expect(screen.getByText(/boom/i).closest('.bg-error')).toBeInTheDocument();
    expect(screen.queryByText('Previous result')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('try-solution')).toHaveLength(0);
  });

  fcIt.prop([whitespaceArb])('should stay empty for any whitespace-only input', whitespace => {
    const { unmount } = renderWithLiveSystem(<TryTool />);

    typeQuery(whitespace);

    expect(screen.getByText(/Enter a Query to get started/)).toBeInTheDocument();
    if (whitespace === '') {
      expect(clearButton()).toBeDisabled();
    } else {
      expect(clearButton()).toBeEnabled();
    }
    expect(performed.performQuery).not.toHaveBeenCalled();
    unmount();
  });
});
