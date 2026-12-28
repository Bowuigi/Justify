import { act, screen } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { PreviewTool } from '../components/preview-tool.tsx';
import { renderWithLiveSystem } from './helpers.ts';

const multiRelationSystem = `${baseSystem}
## test_ing
\`\`\`jtf-relation
desc: $x$ exists
is: 'x \\text{exists}'
where:
  x: number
\`\`\`
`;

const zeroRuleMarkdown = `---
description: Zero Rule System
---

# Syntax
## Unit

\`\`\`jtf-syntax
desc: Unit
suggest: [u]
grammar:
  - name: unit
    desc: One thing
    is: \\star
\`\`\`

# Relations
## test_ing

\`\`\`jtf-relation
desc: $x$ exists
is: 'x \\text{exists}'
where:
  x: unit
\`\`\`
`;

const badExpressionMarkdown = `---
description: 'Bad \\frac{1}'
---

# Syntax
## Unit

\`\`\`jtf-syntax
desc: Unit
suggest: [u]
grammar:
  - name: unit
    desc: One thing
    is: \\star
\`\`\`

# Relations
## test_ing

\`\`\`jtf-relation
desc: $x$ exists
is: 'x \\text{exists}'
where:
  x: unit
\`\`\`
`;

const noRelationsMarkdown = `---
description: No Relations System
---

# Syntax
## Unit

\`\`\`jtf-syntax
desc: Unit
suggest: [u]
grammar:
  - name: unit
    desc: One thing
    is: \\star
\`\`\`
`;

beforeEach(() => {
  vi.useFakeTimers();
});

describe('PreviewTool base system and relations', () => {
  it('should render section headings and base KaTeX without errors', () => {
    const { container } = renderWithLiveSystem(<PreviewTool />);

    expect(screen.getByRole('heading', { level: 2, name: 'Description' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Grammar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Relations' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Add' })).toBeInTheDocument();
    expect(container.querySelectorAll('.katex')).toHaveLength(4);
    expect(container).toHaveNoKatexErrors();
  });

  it('should mark each rules container with the preview-rules class', () => {
    renderWithLiveSystem(<PreviewTool />);

    expect(screen.getByTestId('rules-add')).toHaveClass('preview-rules');
  });

  it('should render relation sections in insertion order with humanized titles', () => {
    renderWithLiveSystem(<PreviewTool />, multiRelationSystem);

    const ids = screen.getAllByTestId(/^relation-/).map(element => element.dataset.testid!);
    expect(ids).toEqual(['relation-add', 'relation-test_ing']);
    expect(screen.getByRole('heading', { level: 3, name: 'Add' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Test Ing' })).toBeInTheDocument();
  });

  it('should render a zero-rule relation header and No rules defined', () => {
    renderWithLiveSystem(<PreviewTool />, zeroRuleMarkdown);

    expect(screen.getByRole('heading', { level: 3, name: 'Test Ing' })).toBeInTheDocument();
    expect(screen.getByText('No rules defined')).toBeInTheDocument();
    expect(screen.queryByTestId('rules-test_ing')).not.toBeInTheDocument();
  });
});

describe('PreviewTool resilience and updates', () => {
  it('should isolate KaTeX errors to the invalid expression', () => {
    const { container } = renderWithLiveSystem(<PreviewTool />, badExpressionMarkdown);

    expect(container.querySelectorAll('.katex-error')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 2, name: 'Grammar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Test Ing' })).toBeInTheDocument();
  });

  it('should render empty relations section when the system has no relations', () => {
    renderWithLiveSystem(<PreviewTool />, noRelationsMarkdown);

    expect(screen.getByRole('heading', { level: 2, name: 'Description' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Grammar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Relations' })).toBeInTheDocument();
    expect(screen.queryAllByTestId(/^relation-/)).toHaveLength(0);
  });

  it('should show the Stale badge and keep previous content after an editor change', async () => {
    const { live } = renderWithLiveSystem(<PreviewTool />);

    await act(() => {
      live.editorBuffer.value = baseSystem.replace('add x y z', 'changed');
    });

    expect(screen.getByText('Stale')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Add' })).toBeInTheDocument();
  });

  it('should update rendered sections when a new verified system arrives', async () => {
    const { live } = renderWithLiveSystem(<PreviewTool />);

    await act(() => {
      live.editorBuffer.value = multiRelationSystem;
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByRole('heading', { level: 3, name: 'Test Ing' })).toBeInTheDocument();
  });
});
