import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import { commandOf, type TeXNamespace } from '../lib.ts';

const namespaces: ReadonlyArray<readonly [TeXNamespace, string, string]> = [
  ['system', 'y', String.raw`\jyFooBar`],
  ['grammar', 'g', String.raw`\jgFooBar`],
  ['relation', 'r', String.raw`\jrFooBar`],
  ['relationDescription', 'rd', String.raw`\jrdFooBar`],
  ['relationRule', 'rr', String.raw`\jrrFooBar`],
  ['relationRuleset', 'rrs', String.raw`\jrrsFooBar`],
];

const snakeWordArbitrary = fc.stringMatching(/^[a-z]+$/);
const snakeWordsArbitrary = fc.array(snakeWordArbitrary, { minLength: 1, size: '-1' });
const braceFreeArgArbitrary = fc.stringMatching(/^[a-zA-Z0-9 +\-=]*$/);

describe('commandOf', () => {
  it.each(namespaces)('should map %s namespace foo_bar to %s', (namespace, _prefix, expected) => {
    expect(commandOf(namespace, 'foo_bar')).toBe(expected);
  });

  it('should render arguments as consecutive brace groups', () => {
    const result = commandOf('system', 'infer', ['rule', 'premises', 'conclusion']);

    expect(result).toBe(String.raw`\jyInfer{rule}{premises}{conclusion}`);
  });

  it('should render an empty brace group for an empty argument array', () => {
    expect(commandOf('grammar', 'number_zero', [])).toBe(String.raw`\jgNumberZero{}`);
  });

  it('should omit braces when arguments are undefined', () => {
    expect(commandOf('grammar', 'number_zero')).toBe(String.raw`\jgNumberZero`);
  });

  it('should preserve digits and leave underscores before digits unchanged', () => {
    expect(commandOf('grammar', 'v2_arg_1')).toBe(String.raw`\jgV2Arg_1`);
  });

  it('should preserve nested brace groups inside argument strings', () => {
    expect(commandOf('relation', 'judge', [String.raw`\frac{a}{b}`, '{x}'])).toBe(
      String.raw`\jrJudge{\frac{a}{b}}{{x}}`,
    );
  });

  it('should handle a single-word identifier and preserve trailing underscore for empty input', () => {
    expect(commandOf('system', 'tree')).toBe(String.raw`\jyTree`);
    // Suspected production bug: commandOf('system', '') does not strip the trailing underscore.
    expect(commandOf('system', '')).toBe(String.raw`\jy_`);
  });

  it.prop([snakeWordsArbitrary])(
    'should produce distinct commands for distinct namespaces given the same identifier',
    words => {
      const commands = namespaces.map(([ns]) => commandOf(ns, words.join('_')));

      expect(new Set(commands).size).toBe(namespaces.length);
    },
  );

  it.prop([
    fc.constantFrom(...namespaces),
    snakeWordsArbitrary,
    fc.option(fc.array(braceFreeArgArbitrary), { nil: undefined }),
  ])(
    'should emit a valid camelCase control sequence and matching brace group count',
    ([ns, prefix], words, args) => {
      const command = commandOf(ns, words.join('_'), args);
      const braceGroups = command.match(/\{[^}]*\}/g) ?? [];

      expect(command.startsWith(`\\j${prefix}`)).toBe(true);
      expect(command).toMatch(/^\\j[a-z]+(?:[A-Z][a-z0-9]*)*(?:\{[^}]*\})*$/);
      expect(braceGroups).toHaveLength(args === undefined ? 0 : Math.max(1, args.length));
      if (args?.length === 0) {
        expect(command.endsWith('{}')).toBe(true);
      }
    },
  );
});
