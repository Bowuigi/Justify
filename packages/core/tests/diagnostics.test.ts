import { fc, it } from '@fast-check/vitest';
import { displayIterable, highlightCorrect, highlightError } from '@justify/core';
import { describe, expect } from 'vitest';

describe('highlightCorrect', () => {
  it('should wrap text with correct style', () => {
    const part = highlightCorrect('alpha');

    expect(part).toEqual({ style: 'correct', text: 'alpha' });
  });

  it.prop([fc.string()])('should preserve any text with correct style', text => {
    const part = highlightCorrect(text);

    expect(part).toEqual({ style: 'correct', text });
  });
});

describe('highlightError', () => {
  it('should wrap text with error style', () => {
    const part = highlightError('broken');

    expect(part).toEqual({ style: 'error', text: 'broken' });
  });

  it.prop([fc.string()])('should preserve any text with error style', text => {
    const part = highlightError(text);

    expect(part).toEqual({ style: 'error', text });
  });
});

describe('displayIterable', () => {
  it('should render an empty iterable with plural label and empty marker', () => {
    expect(displayIterable('option', 'options', [])).toEqual(['options: <empty>']);
  });

  it('should render a single item with singular label and correct highlight', () => {
    expect(displayIterable('option', 'options', ['alpha'])).toEqual([
      'option: ',
      { style: 'correct', text: 'alpha' },
    ]);
  });

  it('should render two items joined by or with plural label', () => {
    expect(displayIterable('option', 'options', ['alpha', 'beta'])).toEqual([
      'options: ',
      { style: 'correct', text: 'alpha' },
      ' or ',
      { style: 'correct', text: 'beta' },
    ]);
  });

  it('should render three items with a comma before or', () => {
    expect(displayIterable('option', 'options', ['alpha', 'beta', 'gamma'])).toEqual([
      'options: ',
      { style: 'correct', text: 'alpha' },
      ', ',
      { style: 'correct', text: 'beta' },
      ' or ',
      { style: 'correct', text: 'gamma' },
    ]);
  });

  it('should consume non-array iterables such as Set', () => {
    const items = new Set(['first', 'second', 'third', 'fourth']);

    expect(displayIterable('item', 'items', items)).toEqual([
      'items: ',
      { style: 'correct', text: 'first' },
      ', ',
      { style: 'correct', text: 'second' },
      ', ',
      { style: 'correct', text: 'third' },
      ' or ',
      { style: 'correct', text: 'fourth' },
    ]);
  });
});

describe('displayIterable invariants', () => {
  it.prop([fc.string(), fc.string(), fc.array(fc.string())])(
    'should highlight every item in order with correct style',
    (singular, plural, items) => {
      const result = displayIterable(singular, plural, items);
      const highlighted = result.filter(part => typeof part !== 'string');

      expect(highlighted).toEqual(items.map(text => ({ style: 'correct', text })));
    },
  );

  it.prop([fc.string(), fc.string(), fc.array(fc.string())])(
    'should return a deterministic number of parts for any length',
    (singular, plural, items) => {
      const expectedLength = items.length === 0 ? 1 : items.length * 2;

      const result = displayIterable(singular, plural, items);

      expect(result).toHaveLength(expectedLength);
    },
  );

  it.prop([fc.string(), fc.string(), fc.array(fc.string(), { minLength: 2 })])(
    'should use the plural prefix, comma separators, and trailing or for multiple items',
    (singular, plural, items) => {
      const result = displayIterable(singular, plural, items);
      const commaCount = result.filter(part => part === ', ').length;

      expect(result[0]).toBe(`${plural}: `);
      expect(result.at(-2)).toBe(' or ');
      expect(result.at(-1)).toEqual({ style: 'correct', text: items.at(-1)! });
      expect(commaCount).toBe(items.length - 2);
    },
  );

  it.prop([fc.string(), fc.string(), fc.uniqueArray(fc.string())])(
    'should produce identical output for a Set and an array with the same order',
    (singular, plural, items) => {
      const fromArray = displayIterable(singular, plural, items);
      const fromSet = displayIterable(singular, plural, new Set(items));

      expect(fromSet).toEqual(fromArray);
    },
  );
});
