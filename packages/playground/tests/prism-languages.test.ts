import * as Prism from 'prismjs';
// Ensure all required grammars are loaded before the test imports
// @ts-expect-error 2882
import 'prismjs/components/prism-yaml';
// @ts-expect-error 2882
import 'prismjs/components/prism-markup';
// @ts-expect-error 2882
import 'prismjs/components/prism-markdown';

// Import the playground module that registers the custom languages
import '../lib/prism-languages.ts';

import { describe, expect, it } from 'vitest';

function tokensOf(code: string): Array<Prism.Token | string> {
  return Prism.tokenize(code, Prism.languages['jtf-rule']!);
}

function insideOf(token: Prism.Token | string | undefined): Array<Prism.Token | string> {
  expect.assert(token instanceof Prism.Token && Array.isArray(token.content));
  return token.content;
}

function tokenPairs(items: Array<Prism.Token | string>): Array<[string, string]> {
  return items
    .filter((item): item is Prism.Token => typeof item !== 'string')
    .map(token => [token.type, typeof token.content === 'string' ? token.content : '']);
}

describe('Prism YAML-backed JTF languages', () => {
  it('should reuse the YAML grammar for jtf-syntax and jtf-relation', () => {
    expect(Prism.languages['jtf-syntax']).toBe(Prism.languages.yaml);
    expect(Prism.languages['jtf-relation']).toBe(Prism.languages.yaml);
  });

  it('should tokenize jtf-syntax and jtf-relation as YAML', () => {
    const syntax = 'desc: Natural number\nsuggest: [n, m]\ngrammar:\n  - name: zero';
    const relation = 'desc: "$n$ plus $m$"\nis: n + m = k\nwhere:\n  n: number';

    const syntaxHtml = Prism.highlight(syntax, Prism.languages['jtf-syntax']!, 'jtf-syntax');
    const relationHtml = Prism.highlight(
      relation,
      Prism.languages['jtf-relation']!,
      'jtf-relation',
    );

    expect(syntaxHtml).toContain('token key');
    expect(relationHtml).toContain('token key');
  });
});

describe('Prism jtf-rule divider-group', () => {
  it('should tokenize a minimal valid divider line with exact inner tokens', () => {
    const [token] = tokensOf('--- [A] r');

    expect.assert(token instanceof Prism.Token);
    expect(token.type).toBe('divider-group');
    expect(tokenPairs(insideOf(token))).toMatchInlineSnapshot(`
      [
        [
          "punctuation",
          "---",
        ],
        [
          "important",
          "[A]",
        ],
        [
          "comment",
          "r",
        ],
      ]
    `);
  });

  it('should allow multiple dashes, whitespace, digits, and underscores in rule ids', () => {
    const [token] = tokensOf('-----\t  [Ind Step]\t  rule_2a');

    expect.assert(token instanceof Prism.Token);
    expect(tokenPairs(insideOf(token))).toMatchInlineSnapshot(`
      [
        [
          "punctuation",
          "-----",
        ],
        [
          "important",
          "[Ind Step]",
        ],
        [
          "comment",
          "rule_2a",
        ],
      ]
    `);
  });

  it.for([
    '-- [A] r',
    '--- [] r',
    '--- [A]B] r',
    '--- [A] Rule',
    '--- [A] 1r',
    '--- [A] r-2',
    'prefix --- [A] r',
    '--- [A] r trailing',
  ])('should reject invalid divider line: %s', line => {
    expect(
      tokensOf(line).some(item => item instanceof Prism.Token && item.type === 'divider-group'),
    ).toBe(false);
  });
});

describe('Prism jtf-rule identifier-map', () => {
  it('should tokenize query and parameter lines with exact inner tokens', () => {
    const tokens = tokensOf('? x, ask as pass\n% a, b');

    const maps = tokens.filter(
      (item): item is Prism.Token => item instanceof Prism.Token && item.type === 'identifier-map',
    );
    expect(maps).toHaveLength(2);
    expect(tokenPairs(insideOf(maps[0]))).toMatchInlineSnapshot(`
      [
        [
          "builtin",
          "?",
        ],
        [
          "punctuation",
          ",",
        ],
        [
          "keyword",
          "as",
        ],
      ]
    `);
    expect(tokenPairs(insideOf(maps[1]))).toMatchInlineSnapshot(`
      [
        [
          "builtin",
          "%",
        ],
        [
          "punctuation",
          ",",
        ],
      ]
    `);
  });

  it.for(['x ? y', '  % a', '?no_space', '%no_space'])(
    'should reject invalid identifier map line: %s',
    line => {
      expect(
        tokensOf(line).some(item => item instanceof Prism.Token && item.type === 'identifier-map'),
      ).toBe(false);
    },
  );
});

describe('Prism jtf-rule relation-call', () => {
  it('should tokenize relation calls and parenthesized constructors', () => {
    const [token] = tokensOf('add_2 x (succ_1 y) (zero_0)');

    expect.assert(token instanceof Prism.Token);
    expect(token.type).toBe('relation-call');
    expect(tokenPairs(insideOf(token))).toMatchInlineSnapshot(`
      [
        [
          "function",
          "add_2",
        ],
        [
          "punctuation",
          "(",
        ],
        [
          "operator",
          "succ_1",
        ],
        [
          "punctuation",
          ")",
        ],
        [
          "punctuation",
          "(",
        ],
        [
          "operator",
          "zero_0",
        ],
        [
          "punctuation",
          ")",
        ],
      ]
    `);
  });

  it.for(['Add x y', '1add x y', '  add x y', 'add', 'add-x y'])(
    'should reject invalid relation call line: %s',
    line => {
      expect(
        tokensOf(line).some(item => item instanceof Prism.Token && item.type === 'relation-call'),
      ).toBe(false);
    },
  );

  it('should highlight only matching lines inside multiline and Markdown fenced blocks', () => {
    const markdown = '# Test\n\n```jtf-rule\n? x\nPlain\n--- [B] base\nadd x (zero) x\n```';

    const highlighted = Prism.highlight(markdown, Prism.languages.markdown!, 'markdown');

    expect(highlighted).toContain('language-jtf-rule');
    expect(highlighted).toContain('token identifier-map');
    expect(highlighted).toContain('token divider-group');
    expect(highlighted).toContain('token relation-call');
  });
});
