import type { Fixity } from '@justify/core';
import { describe, expect, it } from 'vitest';

import { extractTeX } from '../lib.ts';
import { createSingleConstructorSystem } from './helpers.ts';

interface FixityCase {
  label: string;
  id: string;
  fixity: Fixity;
  texParts: Array<string>;
  argCount: number;
  expected: string;
}

const fixityCases: ReadonlyArray<FixityCase> = [
  {
    label: 'none fixity with tex_parts and zero arguments',
    id: 'zero',
    fixity: 'none',
    texParts: ['0'],
    argCount: 0,
    expected: String.raw`\newcommand{\jgItemZero}[0]{0}`,
  },
  {
    label: 'none fixity with multiple tex_parts interleaved with arguments',
    id: 'wrap',
    fixity: 'none',
    texParts: ['(', ')'],
    argCount: 1,
    expected: String.raw`\newcommand{\jgItemWrap}[1]{( #1 )}`,
  },
  {
    label: 'none fixity with empty tex_parts as the first argument',
    id: 'raw',
    fixity: 'none',
    texParts: [],
    argCount: 2,
    expected: String.raw`\newcommand{\jgItemRaw}[2]{#1}`,
  },
  {
    label: 'prefix fixity with tex_parts before arguments',
    id: 'succ',
    fixity: 'prefix',
    texParts: ['S'],
    argCount: 1,
    expected: String.raw`\newcommand{\jgItemSucc}[1]{S #1}`,
  },
  {
    label: 'prefix fixity with fewer tex_parts than arguments without extra spaces',
    id: 'lam',
    fixity: 'prefix',
    texParts: [String.raw`\lambda`],
    argCount: 2,
    expected: String.raw`\newcommand{\jgItemLam}[2]{\lambda #1 #2}`,
  },
  {
    label: 'infix fixity with arguments before tex_parts without trailing spaces',
    id: 'plus',
    fixity: 'infix',
    texParts: ['+'],
    argCount: 2,
    expected: String.raw`\newcommand{\jgItemPlus}[2]{#1 + #2}`,
  },
  {
    label: 'postfix fixity with arguments before tex_parts',
    id: 'fact',
    fixity: 'postfix',
    texParts: ['!'],
    argCount: 1,
    expected: String.raw`\newcommand{\jgItemFact}[1]{#1 !}`,
  },
];

describe('extractTeX fixity rendering', () => {
  it.each(fixityCases)('should render $label', ({ id, fixity, texParts, argCount, expected }) => {
    const system = createSingleConstructorSystem({ id, fixity, texParts, argCount });

    const output = extractTeX(system);

    expect(output).toContain(expected);
  });
});
