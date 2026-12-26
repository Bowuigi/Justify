import { fc, it as fcIt } from '@fast-check/vitest';
import type * as MarkdownDsl from '@justify/markdown-dsl';
import { extractTeX } from '@justify/tex-extractor';
import type * as Validator from '@justify/validator';
import { type Model, useModel } from '@preact/signals';
import { renderHook } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import {
  type LiveSystemModel,
  LiveSystemModelClass,
  processSystemSource,
} from '../models/live-system.ts';

const boundaries = vi.hoisted(() => ({ throwPipeline: false, throwValidator: false }));

vi.mock('@justify/markdown-dsl', async importOriginal => {
  const actual = await importOriginal<typeof MarkdownDsl>();
  return {
    ...actual,
    runPipeline: (...args: Parameters<typeof actual.runPipeline>) => {
      if (boundaries.throwPipeline) throw new Error('pipeline exploded');
      return actual.runPipeline(...args);
    },
  };
});

vi.mock('@justify/validator', async importOriginal => {
  const actual = await importOriginal<typeof Validator>();
  return {
    ...actual,
    validateSystem: (...args: Parameters<typeof actual.validateSystem>) => {
      if (boundaries.throwValidator) throw new Error('validator exploded');
      return actual.validateSystem(...args);
    },
  };
});

function create(initial: string = baseSystem): Model<LiveSystemModel> {
  const { result } = renderHook(() => useModel(() => new LiveSystemModelClass(initial)));
  return result.current;
}

function changeDescription(source: string, description: string): string {
  return source.replace(/^description: .*$/m, `description: ${description}`);
}

function resetModelEnv(): void {
  vi.useFakeTimers();
  boundaries.throwPipeline = false;
  boundaries.throwValidator = false;
}

describe('processSystemSource', () => {
  fcIt.prop([fc.string({ unit: fc.constantFrom(' ', '\t', '\n', '\r') })])(
    'should reject any whitespace-only source with markdown-dsl diagnostics',
    whitespace => {
      const result = processSystemSource(whitespace);

      expect(result.status).toBe('invalid');
      if (result.status !== 'invalid') return;
      expect(result.diagnostics.length).toBeGreaterThan(0);
      expect(result.diagnostics.every(diagnostic => diagnostic.origin === 'markdown-dsl')).toBe(
        true,
      );
    },
  );
});

describe('LiveSystemModelClass initialization', () => {
  beforeEach(resetModelEnv);

  it('should initialize with a valid state and verified system for the base system', () => {
    const live = create();

    expect(live.state.value).toEqual({ is: 'valid' });
    expect(live.verifiedSystem.value).toBeDefined();
    expect(live.outOfDate.value).toBe(false);
  });

  it('should reject an invalid initial Markdown system with diagnostic details', () => {
    expect(() => create('   \n')).toThrow(
      'The initial system must be valid.\nNo metadata provided at the start of the document',
    );
  });

  it('should format styled and multi-diagnostic validator errors when rejecting initial source', () => {
    const broken = baseSystem.replace('add x y z', 'missing x y z\nalso_missing x y z');

    let caughtMessage = '';
    try {
      create(broken);
      expect.unreachable('Expected create to throw');
    } catch (error) {
      caughtMessage = error instanceof Error ? error.message : String(error);
    }

    const lines = caughtMessage.split('\n');
    expect(lines[0]).toBe('The initial system must be valid.');
    expect(lines[1]).toBe('Undefined relation in premise: missing');
    expect(lines[2]).toBe('Undefined relation in premise: also_missing');
  });
});

describe('LiveSystemModelClass debounce and staleness', () => {
  beforeEach(resetModelEnv);

  it('should debounce edits for 300 ms before updating state', () => {
    const live = create();
    live.editorBuffer.value = changeDescription(baseSystem, '[');

    vi.advanceTimersByTime(299);
    expect(live.state.value).toEqual({ is: 'valid' });

    vi.advanceTimersByTime(1);
    expect(live.state.value.is).toBe('invalid');
  });

  it('should cancel an earlier invalid timer when a later valid edit arrives', () => {
    const live = create();
    live.editorBuffer.value = changeDescription(baseSystem, '[');

    vi.advanceTimersByTime(250);
    live.editorBuffer.value = changeDescription(baseSystem, 'Recovered');

    vi.advanceTimersByTime(100);
    expect(live.state.value).toEqual({ is: 'valid' });
    expect(live.outOfDate.value).toBe(true);

    vi.advanceTimersByTime(200);
    expect(live.state.value).toEqual({ is: 'valid' });
    expect(live.outOfDate.value).toBe(false);
  });

  it('should stay stale when undoing to known-good text until validation finishes', () => {
    const live = create();
    const knownGood = changeDescription(baseSystem, 'Known good');
    live.editorBuffer.value = knownGood;
    vi.advanceTimersByTime(300);

    live.editorBuffer.value = changeDescription(baseSystem, '[');
    vi.advanceTimersByTime(300);

    live.editorBuffer.value = knownGood;
    expect(live.outOfDate.value).toBe(true);
    vi.advanceTimersByTime(299);
    expect(live.outOfDate.value).toBe(true);
    vi.advanceTimersByTime(1);
    expect(live.outOfDate.value).toBe(false);
  });
});

describe('LiveSystemModelClass diagnostics and preamble', () => {
  beforeEach(resetModelEnv);

  it('should produce only Markdown DSL diagnostics for a Markdown error', () => {
    const live = create();
    live.editorBuffer.value = changeDescription(baseSystem, '[');

    vi.advanceTimersByTime(300);

    const state = live.state.value;
    expect(state.is).toBe('invalid');
    if (state.is !== 'invalid') return;
    expect(state.diagnostics[0]!.source).toBe('<editor>');
    expect(state.diagnostics.every(diagnostic => diagnostic.origin === 'markdown-dsl')).toBe(true);
  });

  it('should produce validator diagnostics for a semantic error', () => {
    const live = create();
    live.editorBuffer.value = baseSystem.replace('add x y z', 'missing x y z');

    vi.advanceTimersByTime(300);

    const state = live.state.value;
    expect(state.is).toBe('invalid');
    if (state.is !== 'invalid') return;
    expect(state.diagnostics[0]!.source).toBe('<editor>');
    expect(state.diagnostics.every(diagnostic => diagnostic.origin === 'validator')).toBe(true);
  });

  it('should keep the previous verified system and preamble after an invalid attempt', () => {
    const live = create();
    const previousSystem = live.verifiedSystem.value;
    const previousPreamble = live.texPreamble.value;

    live.editorBuffer.value = changeDescription(baseSystem, '[');
    vi.advanceTimersByTime(300);

    expect(live.state.value.is).toBe('invalid');
    expect(live.verifiedSystem.value).toBe(previousSystem);
    expect(live.texPreamble.value).toBe(previousPreamble);
    expect(live.outOfDate.value).toBe(true);
  });
});

describe('LiveSystemModelClass preamble updates', () => {
  beforeEach(resetModelEnv);

  it('should update the TeX preamble with the verified system after a valid edit', () => {
    const live = create();
    const previousPreamble = live.texPreamble.value;
    expect(previousPreamble).toEqual(extractTeX(live.verifiedSystem.value));

    live.editorBuffer.value = changeDescription(baseSystem, 'Changed');
    vi.advanceTimersByTime(300);

    expect(live.state.value.is).toBe('valid');
    expect(live.texPreamble.value).toEqual(extractTeX(live.verifiedSystem.value));
    expect(live.texPreamble.value).not.toEqual(previousPreamble);
  });
});

describe('LiveSystemModelClass markdown-dsl error boundary', () => {
  beforeEach(resetModelEnv);

  it('should return a complete boundary diagnostic when the Markdown DSL throws', () => {
    const live = create();
    const previous = live.verifiedSystem.value;
    boundaries.throwPipeline = true;

    live.editorBuffer.value = changeDescription(baseSystem, 'Changed');
    vi.advanceTimersByTime(300);

    expect(live.state.value).toEqual({
      is: 'invalid',
      diagnostics: [
        {
          source: '<editor>',
          origin: 'markdown-dsl',
          message: ['The Markdown DSL failed unexpectedly.'],
          hints: [],
          relatedLocations: [],
        },
      ],
    });
    expect(live.verifiedSystem.value).toBe(previous);
    expect(live.outOfDate.value).toBe(true);
  });
});

describe('LiveSystemModelClass validator error boundary', () => {
  beforeEach(resetModelEnv);

  it('should return a complete boundary diagnostic when the validator throws', () => {
    const live = create();
    const previous = live.verifiedSystem.value;
    boundaries.throwValidator = true;

    live.editorBuffer.value = changeDescription(baseSystem, 'Changed');
    vi.advanceTimersByTime(300);

    expect(live.state.value).toEqual({
      is: 'invalid',
      diagnostics: [
        {
          source: '<editor>',
          origin: 'validator',
          message: ['The validator failed unexpectedly.'],
          hints: [],
          relatedLocations: [],
        },
      ],
    });
    expect(live.verifiedSystem.value).toBe(previous);
    expect(live.outOfDate.value).toBe(true);
  });
});
