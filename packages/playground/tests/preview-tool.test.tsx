import { type Model, useModel } from '@preact/signals';
import { act, render, renderHook, screen } from '@testing-library/preact';
import type { JSX } from 'preact/jsx-runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import { PreviewTool } from '../components/preview-tool.tsx';
import { LiveSystemProvider } from '../hooks/use-live-system.tsx';
import { LiveSystemModelClass, type LiveSystemModel } from '../models/live-system.ts';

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

function create(source: string): Model<LiveSystemModel> {
  const { result } = renderHook(() => useModel(() => new LiveSystemModelClass(source)));
  return result.current;
}

function Tool({ model }: { model: LiveSystemModel }): JSX.Element {
  return (
    <LiveSystemProvider model={model}>
      <PreviewTool />
    </LiveSystemProvider>
  );
}

function mount(source: string): { live: Model<LiveSystemModel>; container: Element } {
  const live = create(source);
  const { container } = render(<Tool model={live} />);
  return { live, container };
}

describe('PreviewTool base system and relations', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('should render section headings and base KaTeX without errors', () => {
    const { container } = mount(baseSystem);

    expect(screen.getByRole('heading', { level: 2, name: 'Description' })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Grammar' })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Relations' })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: 'Add' })).not.toBeNull();
    expect(container.querySelectorAll('.katex')).toHaveLength(4);
    expect(container.querySelector('.katex-error')).toBeNull();
  });

  it('should mark each rules container with the preview-rules class', () => {
    mount(baseSystem);

    expect(screen.getByTestId('rules-add').classList.contains('preview-rules')).toBe(true);
  });

  it('should render relation sections in insertion order with humanized titles', () => {
    mount(multiRelationSystem);

    const ids = screen.getAllByTestId(/^relation-/).map(element => element.dataset.testid!);
    expect(ids).toEqual(['relation-add', 'relation-test_ing']);
    expect(screen.getByRole('heading', { level: 3, name: 'Add' })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: 'Test Ing' })).not.toBeNull();
  });

  it('should render a zero-rule relation header and No rules defined', () => {
    mount(zeroRuleMarkdown);

    expect(screen.getByRole('heading', { level: 3, name: 'Test Ing' })).not.toBeNull();
    expect(screen.getByText('No rules defined')).not.toBeNull();
    expect(screen.queryByTestId('rules-test_ing')).toBeNull();
  });
});

describe('PreviewTool resilience and updates', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('should isolate KaTeX errors to the invalid expression', () => {
    const { container } = mount(badExpressionMarkdown);

    expect(container.querySelectorAll('.katex-error')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 2, name: 'Grammar' })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: 'Test Ing' })).not.toBeNull();
  });

  it('should render empty relations section when the system has no relations', () => {
    mount(noRelationsMarkdown);

    expect(screen.getByRole('heading', { level: 2, name: 'Description' })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Grammar' })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Relations' })).not.toBeNull();
    expect(screen.queryAllByTestId(/^relation-/)).toHaveLength(0);
  });

  it('should show the Stale badge and keep previous content after an editor change', async () => {
    const { live } = mount(baseSystem);

    await act(() => {
      live.editorBuffer.value = baseSystem.replace('add x y z', 'changed');
    });

    expect(screen.getByText('Stale')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: 'Add' })).not.toBeNull();
  });

  it('should update rendered sections when a new verified system arrives', async () => {
    const { live } = mount(baseSystem);

    await act(() => {
      live.editorBuffer.value = multiRelationSystem;
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByRole('heading', { level: 3, name: 'Test Ing' })).not.toBeNull();
  });
});
