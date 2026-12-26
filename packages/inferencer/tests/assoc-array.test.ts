import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import { AssocArray } from '../assoc-array.ts';

fc.configureGlobal({ seed: 2026 });

describe('AssocArray lastKey', () => {
  it('should return null when looking up an empty array', () => {
    const assoc = new AssocArray<string, number>([]);

    const result = assoc.lastKey(key => key === 'missing');

    expect(result).toBeNull();
  });

  it('should return the value from the last matching entry', () => {
    const assoc = new AssocArray([
      { key: 'target', value: 1 },
      { key: 'other', value: 2 },
      { key: 'target', value: 3 },
    ]);

    const result = assoc.lastKey(key => key === 'target');

    expect(result).toBe(3);
  });

  it('should return null when no entry matches', () => {
    const assoc = new AssocArray([
      { key: 'first', value: 1 },
      { key: 'second', value: 2 },
    ]);

    const result = assoc.lastKey(key => key === 'missing');

    expect(result).toBeNull();
  });

  it.prop([
    fc.array(fc.tuple(fc.integer({ min: 0, max: 5 }), fc.integer())),
    fc.integer({ min: 0, max: 5 }),
  ])('should match a reverse linear search over inserted entries', (entries, target) => {
    const assoc = new AssocArray(entries.map(([key, value]) => ({ key, value })));
    const expected = entries.findLast(([key]) => key === target)?.[1] ?? null;

    const actual = assoc.lastKey(key => key === target);

    expect(actual).toBe(expected);
  });
});

describe('AssocArray insert', () => {
  it('should insert without mutating the original instance', () => {
    const original = new AssocArray<string, number>([{ key: 'first', value: 1 }]);

    const extended = original.insert('second', 2);

    expect(extended).not.toBe(original);
    expect(original.data).toEqual([{ key: 'first', value: 1 }]);
    expect(extended.data).toEqual([
      { key: 'first', value: 1 },
      { key: 'second', value: 2 },
    ]);
  });

  it.prop([fc.array(fc.tuple(fc.string(), fc.integer())), fc.string(), fc.integer()])(
    'should return the most recently inserted value for a key',
    (entries, key, value) => {
      const assoc = entries.reduce(
        (acc, [entryKey, entryValue]) => acc.insert(entryKey, entryValue),
        new AssocArray<string, number>([]),
      );

      const extended = assoc.insert(key, value);

      expect(extended.lastKey(candidate => candidate === key)).toBe(value);
      expect(extended.data.length).toBe(assoc.data.length + 1);
    },
  );
});
