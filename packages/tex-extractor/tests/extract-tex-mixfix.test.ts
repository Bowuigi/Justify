import { fc, it } from '@fast-check/vitest';
import type { Fixity } from '@justify/core';
import { describe, expect } from 'vitest';

import { extractTeX } from '../lib.ts';
import { createSingleConstructorSystem } from './helpers.ts';

fc.configureGlobal({ seed: 2026 });

const partsLeading = new Set<Fixity>(['none', 'prefix']);
const allFixities: ReadonlyArray<Fixity> = ['none', 'prefix', 'infix', 'postfix'];
const texPartArbitrary = fc.stringMatching(/^[a-zA-Z0-9\\+!=()]{1,4}$/);

const fixityExamples: ReadonlyArray<readonly [Fixity, ReadonlyArray<string>, number, string]> = [
  ['none', ['0'], 0, '0'],
  ['none', ['(', ')'], 1, '( #1 )'],
  ['none', [], 2, '#1'],
  ['prefix', ['S'], 1, 'S #1'],
  ['infix', ['+'], 2, '#1 + #2'],
  ['postfix', ['!'], 1, '#1 !'],
];

function extractMacroBody(output: string, arity: number): string {
  const pattern = new RegExp(String.raw`\\newcommand\{\\jgItemOp\}\[${arity}\]\{([^}]*)\}`);
  return pattern.exec(output)![1]!;
}

describe('extractTeX fixity rendering', () => {
  it.each(fixityExamples)(
    'should render %s fixity with tex_parts %j and %d args',
    (fixity, texParts, argCount, expected) => {
      const system = createSingleConstructorSystem({
        id: 'op',
        fixity,
        texParts: [...texParts],
        argCount,
      });

      const output = extractTeX(system);

      expect(output).toContain(String.raw`\newcommand{\jgItemOp}[${argCount}]{${expected}}`);
    },
  );

  it.prop([
    fc.constantFrom(...allFixities),
    fc.array(texPartArbitrary, { minLength: 1, maxLength: 4 }),
    fc.integer({ min: 0, max: 4 }),
  ])('should interleave tex_parts and arguments in fixity order', (fixity, texParts, argCount) => {
    const system = createSingleConstructorSystem({ id: 'op', fixity, texParts, argCount });
    const args = Array.from({ length: argCount }, (_, index) => `#${index + 1}`);
    const [first, second] = partsLeading.has(fixity) ? [texParts, args] : [args, texParts];
    const pairs = Math.min(first.length, second.length);

    const tokens = extractMacroBody(extractTeX(system), argCount).split(' ');

    expect(tokens).toHaveLength(texParts.length + argCount);
    expect(tokens.filter(token => !token.startsWith('#'))).toEqual(texParts);
    expect(tokens.filter(token => token.startsWith('#'))).toEqual(args);
    expect(tokens.slice(0, pairs * 2).filter((_, index) => index % 2 === 0)).toEqual(
      first.slice(0, pairs),
    );
    expect(tokens.slice(0, pairs * 2).filter((_, index) => index % 2 === 1)).toEqual(
      second.slice(0, pairs),
    );
  });
});
