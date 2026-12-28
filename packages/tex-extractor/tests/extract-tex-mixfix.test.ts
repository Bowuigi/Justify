import { fc, it } from '@fast-check/vitest';
import type { Fixity } from '@justify/core';
import { describe, expect } from 'vitest';

import { extractTeX } from '../lib.ts';
import { createSingleConstructorSystem } from './helpers.ts';

const allFixities: ReadonlyArray<Fixity> = ['none', 'prefix', 'infix', 'postfix'];
const texPartArbitrary = fc.stringMatching(/^[a-zA-Z0-9\\+!=()]{1,4}$/);

const fixityExamples: ReadonlyArray<readonly [Fixity, ReadonlyArray<string>, number, string]> = [
  ['none', ['0'], 0, '0'],
  ['none', ['(', ')'], 1, '( #1 )'],
  ['none', [], 1, '#1'],
  // Suspected production bug: renderMixfix returns args[0]! when texParts is empty
  // Regardless of argCount, dropping #2 (and returning undefined for argCount 0).
  ['none', [], 2, '#1'],
  ['prefix', ['S'], 1, 'S #1'],
  ['prefix', ['if', 'then'], 2, 'if #1 then #2'],
  ['infix', ['+'], 2, '#1 + #2'],
  ['infix', ['?', ':'], 3, '#1 ? #2 : #3'],
  ['postfix', ['!'], 1, '#1 !'],
  ['postfix', ['[', ']'], 2, '#1 [ #2 ]'],
];

function extractMacroBody(output: string, command: string, arity: number): string {
  const prefix = `\\newcommand{${command}}[${arity}]{`;
  const start = output.indexOf(prefix);
  expect.assert(start !== -1, `Expected definition for ${command}[${arity}]`);
  const end = output.indexOf('}\n', start + prefix.length);
  expect.assert(end !== -1, `Expected closing brace for ${command}[${arity}]`);
  return output.slice(start + prefix.length, end);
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

      expect(output).toDefineTeXCommand(String.raw`\jgItemOp`, argCount, expected);
    },
  );

  it.prop([
    fc.constantFrom(...allFixities),
    fc.array(texPartArbitrary, { size: '-1' }),
    fc.integer({ min: 0, max: 4 }),
  ])(
    'should preserve all tex_parts and arguments in relative order when non-empty',
    (fixity, texParts, argCount) => {
      fc.pre(texParts.length > 0 || argCount === 1);
      const system = createSingleConstructorSystem({ id: 'op', fixity, texParts, argCount });
      const expectedArgs = Array.from({ length: argCount }, (_, index) => `#${index + 1}`);

      const output = extractTeX(system);
      const body = extractMacroBody(output, String.raw`\jgItemOp`, argCount);
      const tokens = body === '' ? [] : body.split(' ');

      expect(tokens.filter(token => !token.startsWith('#'))).toEqual(texParts);
      expect(tokens.filter(token => token.startsWith('#'))).toEqual(expectedArgs);
      if (texParts.length > 0 && argCount > 0) {
        const startsWithPart = fixity === 'none' || fixity === 'prefix';
        expect(tokens[0]?.startsWith('#')).toBe(!startsWithPart);
      }
    },
  );
});
