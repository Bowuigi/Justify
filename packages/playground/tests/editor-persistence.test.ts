import { fc, it as fcIt } from '@fast-check/vitest';
import { useModel } from '@preact/signals';
import { renderHook } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import baseSystem from '../base-system.jtf.md?raw';
import {
  BUFFER_KEY,
  readStoredBuffer,
  resolveEditorStartup,
  useEditorPersistence,
  writeStoredBuffer,
} from '../hooks/use-editor-persistence.ts';
import { type LiveSystemModel, LiveSystemModelClass } from '../models/live-system.ts';

fc.configureGlobal({ seed: 2026 });

function changeDescription(source: string, description: string): string {
  return source.replace(/^description: .*$/m, `description: ${description}`);
}

function createPersisted(initialBuffer: string | null): LiveSystemModel {
  const { result } = renderHook(() => {
    const model = useModel(() => new LiveSystemModelClass(baseSystem));
    useEditorPersistence(model, initialBuffer);
    return model;
  });

  return result.current;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('editor buffer reading and writing', () => {
  it('should return null for a missing buffer', () => {
    expect(readStoredBuffer()).toEqual({ buffer: null, error: false });
  });

  it('should return an absent buffer and error flag when reading throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    expect(readStoredBuffer()).toEqual({ buffer: null, error: true });
  });

  it('should write a stored buffer', () => {
    const written = writeStoredBuffer('buffer');

    expect(written).toBe(true);
    expect(localStorage.getItem(BUFFER_KEY)).toBe('buffer');
  });

  it('should return false when writing throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    expect(writeStoredBuffer('buffer')).toBe(false);
  });
});

describe('editor buffer properties', () => {
  fcIt.prop([fc.string().filter(value => value.trim() !== '')])(
    'should round-trip any non-whitespace buffer through localStorage',
    value => {
      localStorage.clear();

      expect(writeStoredBuffer(value)).toBe(true);
      expect(readStoredBuffer()).toEqual({ buffer: value, error: false });
    },
  );

  fcIt.prop([fc.string({ unit: fc.constantFrom(' ', '\t', '\n', '\r') })])(
    'should treat any whitespace-only stored buffer as absent',
    whitespace => {
      localStorage.setItem(BUFFER_KEY, whitespace);

      expect(readStoredBuffer()).toEqual({ buffer: null, error: false });
    },
  );
});

describe('resolveEditorStartup', () => {
  it('should use a valid stored buffer as the base', () => {
    const stored = changeDescription(baseSystem, 'Stored valid');
    localStorage.setItem(BUFFER_KEY, stored);

    const startup = resolveEditorStartup(baseSystem);

    expect(startup.baseSource).toBe(stored);
    expect(startup.initialBuffer).toBeNull();
  });

  it('should fall back to the base system for an invalid stored buffer', () => {
    const invalid = changeDescription(baseSystem, '[');
    localStorage.setItem(BUFFER_KEY, invalid);

    const startup = resolveEditorStartup(baseSystem);

    expect(startup.baseSource).toBe(baseSystem);
    expect(startup.initialBuffer).toBe(invalid);
  });

  it('should use the base system when nothing is stored', () => {
    const startup = resolveEditorStartup(baseSystem);

    expect(startup.baseSource).toBe(baseSystem);
    expect(startup.initialBuffer).toBeNull();
  });

  it('should report a storage read error', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    const startup = resolveEditorStartup(baseSystem);

    expect(startup.baseSource).toBe(baseSystem);
    expect(startup.storageError).toBe(true);
  });
});

describe('useEditorPersistence', () => {
  it.each([
    { label: 'valid', description: 'Changed' },
    { label: 'invalid', description: '[' },
  ])('should save a $label buffer after the validation tick', ({ description }) => {
    vi.useFakeTimers();
    const live = createPersisted(null);
    const updated = changeDescription(baseSystem, description);

    live.editorBuffer.value = updated;
    vi.advanceTimersByTime(300);

    expect(localStorage.getItem(BUFFER_KEY)).toBe(updated);
  });

  it('should restore the initial buffer after mount', () => {
    const stored = changeDescription(baseSystem, 'Restored');

    const live = createPersisted(stored);

    expect(live.editorBuffer.peek()).toBe(stored);
    expect(localStorage.getItem(BUFFER_KEY)).toBe(stored);
  });

  it('should keep the base buffer when there is nothing to restore', () => {
    const live = createPersisted(null);

    expect(live.editorBuffer.peek()).toBe(baseSystem);
    expect(localStorage.getItem(BUFFER_KEY)).toBe(baseSystem);
  });
});
