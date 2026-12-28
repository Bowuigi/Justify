import type { Diagnostic } from '@justify/core';
import { render, screen } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { DiagnosticCard } from '../components/diagnostic-card.tsx';
import { LocationPath } from '../components/location-path.tsx';
import { RichText } from '../components/rich-text.tsx';
import { ValidateTool } from '../components/validate-tool.tsx';
import { createLiveSystem, renderWithLiveSystem } from './helpers.ts';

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

function minimalDiagnostic(
  origin: Diagnostic['origin'],
  source: string,
  message: string,
): Diagnostic {
  return { source, origin, message: [message], hints: [], relatedLocations: [] };
}

describe('RichText', () => {
  it('should show plain string parts without extra styling', () => {
    render(<RichText richText={['plain text']} />);

    const span = screen.getByText('plain text');
    expect(span).not.toHaveClass('font-bold');
  });

  it('should show correct parts with bold success styling', () => {
    render(<RichText richText={[{ style: 'correct', text: 'good' }]} />);

    const span = screen.getByText('good');
    expect(span).toHaveClass('font-bold', 'text-success');
  });

  it('should show error parts with bold error styling', () => {
    render(<RichText richText={[{ style: 'error', text: 'bad' }]} />);

    const span = screen.getByText('bad');
    expect(span).toHaveClass('font-bold', 'text-error');
  });
});

describe('LocationPath', () => {
  it('should show every segment in order', () => {
    render(<LocationPath path={['relations', 0, 'name']} />);

    const items = screen.getAllByRole('listitem');
    expect(items.map(item => item.textContent)).toEqual(['relations', '0', 'name']);
  });

  it('should render without link destinations', () => {
    const { container } = render(<LocationPath path={['relations', 0]} />);

    expect(container.querySelector('a')).not.toBeInTheDocument();
    expect(container.querySelector('[href]')).not.toBeInTheDocument();
  });
});

describe('DiagnosticCard', () => {
  it('should show its origin, message, hints, and related locations', () => {
    render(<DiagnosticCard diagnostic={validatorDiagnostic()} />);

    expect(screen.getByText('Validator')).toBeInTheDocument();
    expect(screen.getByText('Invalid relation')).toBeInTheDocument();
    expect(screen.getByText('missing')).toBeInTheDocument();
    expect(screen.getByText('Did you mean:')).toBeInTheDocument();
    expect(screen.getByText('add')).toBeInTheDocument();
    expect(screen.getByText('In:')).toBeInTheDocument();
    expect(screen.getByText('Conflicts with:')).toBeInTheDocument();
  });

  it('should omit the validator error code', () => {
    render(<DiagnosticCard diagnostic={validatorDiagnostic()} />);

    expect(screen.queryByText('FAKE-CODE')).not.toBeInTheDocument();
  });

  it('should use the visual breadcrumb for a path location', () => {
    render(<DiagnosticCard diagnostic={validatorDiagnostic()} />);

    expect(screen.getByText('relations').closest('.breadcrumbs')).toBeInTheDocument();
  });

  it('should format a line-span location with both line numbers', () => {
    render(<DiagnosticCard diagnostic={validatorDiagnostic()} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Lines 10 - 12');
  });
});

describe('DiagnosticCard origins', () => {
  it.for([
    {
      origin: 'markdown-dsl',
      source: '<editor>',
      msg: 'Malformed YAML front matter',
      label: 'Markdown DSL',
    },
    {
      origin: 'json-parsing',
      source: '<query>',
      msg: 'Unexpected end of JSON input',
      label: 'JSON parsing',
    },
  ] as const)(
    'should show the $origin origin label and omit empty sections',
    ({ origin, source, msg, label }) => {
      render(<DiagnosticCard diagnostic={minimalDiagnostic(origin, source, msg)} />);

      const alert = screen.getByRole('alert');
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(alert).toHaveTextContent(msg);
      expect(screen.queryByRole('list')).not.toBeInTheDocument();
      // Only the message row and origin badge should render (no empty hints or related-location wrappers).
      expect(alert.children).toHaveLength(2);
    },
  );
});

describe('ValidateTool', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('should show All good! for a valid state', () => {
    renderWithLiveSystem(<ValidateTool />);

    expect(screen.getByText('All good!')).toBeInTheDocument();
  });

  it('should show one card for every diagnostic in an invalid state', () => {
    const live = createLiveSystem();
    live.editorBuffer.value = baseSystem.replace('add x y z', 'missing x y z');
    vi.advanceTimersByTime(300);

    const state = live.state.value;
    expect.assert(state.is === 'invalid');

    renderWithLiveSystem(<ValidateTool />, live);

    expect(screen.getAllByRole('alert')).toHaveLength(state.diagnostics.length);
  });
});
