import type { Diagnostic } from '@justify/core';
import { type Model, useModel } from '@preact/signals';
import { render, renderHook, screen } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { DiagnosticCard } from '../components/diagnostic-card.tsx';
import { LocationPath } from '../components/location-path.tsx';
import { RichText } from '../components/rich-text.tsx';
import { ValidateTool } from '../components/validate-tool.tsx';
import { LiveSystemProvider } from '../hooks/use-live-system.tsx';
import { type LiveSystemModel, LiveSystemModelClass } from '../models/live-system.ts';

function create(initial: string = baseSystem): Model<LiveSystemModel> {
  const { result } = renderHook(() => useModel(() => new LiveSystemModelClass(initial)));
  return result.current;
}

function validatorDiagnostic(): Diagnostic {
  return {
    source: '<editor>',
    origin: 'validator',
    code: 'FAKE-CODE',
    message: ['Invalid relation ', { style: 'error', text: 'missing' }],
    hints: [['Did you mean:', { style: 'correct', text: 'add' }]],
    relatedLocations: [
      { label: 'In', location: { is: 'path', path: ['relations', 0] } },
      { label: 'Conflicts with', location: { is: 'line-span', start: 10, end: 12 } },
    ],
  };
}

function markdownDslDiagnostic(): Diagnostic {
  return {
    source: '<editor>',
    origin: 'markdown-dsl',
    message: ['Malformed YAML front matter'],
    hints: [],
    relatedLocations: [],
  };
}

function jsonParsingDiagnostic(): Diagnostic {
  return {
    source: '<query>',
    origin: 'json-parsing',
    message: ['Unexpected end of JSON input'],
    hints: [],
    relatedLocations: [],
  };
}

describe('RichText', () => {
  it('should show plain string parts without extra styling', () => {
    const { container } = render(<RichText richText={['plain text']} />);

    const span = container.querySelector('span span')!;
    expect(span.textContent).toBe('plain text');
    expect(span.classList.contains('font-bold')).toBe(false);
  });

  it('should show correct parts with bold success styling', () => {
    render(<RichText richText={[{ style: 'correct', text: 'good' }]} />);

    const span = screen.getByText('good');
    expect(span.classList.contains('font-bold')).toBe(true);
    expect(span.classList.contains('text-success')).toBe(true);
  });

  it('should show error parts with bold error styling', () => {
    render(<RichText richText={[{ style: 'error', text: 'bad' }]} />);

    const span = screen.getByText('bad');
    expect(span.classList.contains('font-bold')).toBe(true);
    expect(span.classList.contains('text-error')).toBe(true);
  });
});

describe('LocationPath', () => {
  it('should show every segment in order', () => {
    render(<LocationPath path={['relations', 0, 'name']} />);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]!.textContent).toBe('relations');
    expect(items[1]!.textContent).toBe('0');
    expect(items[2]!.textContent).toBe('name');
  });

  it('should render without link destinations', () => {
    const { container } = render(<LocationPath path={['relations', 0]} />);

    expect(container.querySelector('a')).toBeNull();
    expect(container.querySelector('[href]')).toBeNull();
  });
});

describe('DiagnosticCard', () => {
  it('should show its origin, message, hints, and related locations', () => {
    render(<DiagnosticCard diagnostic={validatorDiagnostic()} />);

    expect(screen.getByText('Validator')).not.toBeNull();
    expect(screen.getByText('Invalid relation')).not.toBeNull();
    expect(screen.getByText('missing')).not.toBeNull();
    expect(screen.getByText('Did you mean:')).not.toBeNull();
    expect(screen.getByText('add')).not.toBeNull();
    expect(screen.getByText('In:')).not.toBeNull();
    expect(screen.getByText('Conflicts with:')).not.toBeNull();
  });

  it('should omit the validator error code', () => {
    render(<DiagnosticCard diagnostic={validatorDiagnostic()} />);

    expect(screen.queryByText('FAKE-CODE')).toBeNull();
  });

  it('should use the visual breadcrumb for a path location', () => {
    render(<DiagnosticCard diagnostic={validatorDiagnostic()} />);

    expect(screen.getByText('relations').closest('.breadcrumbs')).not.toBeNull();
  });

  it('should format a line-span location with both line numbers', () => {
    render(<DiagnosticCard diagnostic={validatorDiagnostic()} />);

    expect(screen.getByRole('alert').textContent).toContain('Lines 10 - 12');
  });

  it('should show the Markdown DSL origin label and omit empty sections', () => {
    render(<DiagnosticCard diagnostic={markdownDslDiagnostic()} />);

    expect(screen.getByText('Markdown DSL')).not.toBeNull();
    expect(screen.getByRole('alert').children).toHaveLength(2);
  });

  it('should show the JSON parsing origin label', () => {
    render(<DiagnosticCard diagnostic={jsonParsingDiagnostic()} />);

    expect(screen.getByText('JSON parsing')).not.toBeNull();
  });
});

describe('ValidateTool', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('should show All good! for a valid state', () => {
    const live = create();

    render(
      <LiveSystemProvider model={live}>
        <ValidateTool />
      </LiveSystemProvider>,
    );

    expect(screen.getByText('All good!')).not.toBeNull();
  });

  it('should show one card for every diagnostic in an invalid state', () => {
    const live = create();
    live.editorBuffer.value = baseSystem.replace('add x y z', 'missing x y z');
    vi.advanceTimersByTime(300);

    const state = live.state.value;
    expect(state.is).toBe('invalid');
    if (state.is !== 'invalid') return;

    render(
      <LiveSystemProvider model={live}>
        <ValidateTool />
      </LiveSystemProvider>,
    );

    expect(screen.getAllByRole('alert')).toHaveLength(state.diagnostics.length);
  });
});
