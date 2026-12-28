import { fc, it } from '@fast-check/vitest';
import type { Diagnostic, System } from '@justify/core';
import { describe, expect } from 'vitest';

import { extract } from './helpers.ts';

type GrammarEntry = System['syntax'][string]['grammar'][number];

function argNames(count: number): Array<string> {
  return Array.from({ length: count }, (_, index) => `a${index}`);
}

function whereLines(ids: Array<string>, aliasFirst = false): string {
  return ids
    .map((id, index) => `      ${id}: item${aliasFirst && index === 0 ? ' as x' : ''}`)
    .join('\n');
}

function expectedArgs(
  ids: Array<string>,
  aliasFirst = false,
): Array<{ id: string; tex: string; from: string }> {
  return ids.map((id, index) => ({
    id,
    tex: aliasFirst && index === 0 ? 'x' : id,
    from: 'item',
  }));
}

function extractGrammarEntry(
  is: string,
  where?: string,
): { entry: GrammarEntry | undefined; diagnostics: Array<Diagnostic> } {
  const whereBlock = where === undefined ? '' : `\n    where:\n${where}`;
  const markdown = `---\ndescription: Grammar test\n---\n\n# Syntax\n\n## Item\n\n~~~jtf-syntax\ndesc: Item\nsuggest: [x]\ngrammar:\n  - name: op\n    desc: Op\n    is: '${is}'${whereBlock}\n~~~\n`;
  const { extracted, diagnostics } = extract(markdown);
  return { entry: extracted.syntax.item?.grammar[0], diagnostics };
}

function ruleSystem(syntaxSection: string, heading: string, relBody: string, rule: string): string {
  return `---\ndescription: Rule test\n---\n\n${syntaxSection}# Relations\n\n${heading}\n\n~~~jtf-relation\ndesc: Rel\n${relBody}\n~~~\n\n~~~jtf-rule\n${rule}\n~~~\n`;
}

const opArb = fc.constantFrom('+', '-', '*', '!', '(', ')');
const opsArb = fc.array(opArb, { minLength: 1, size: '-1' });

const NESTED_INFERENCE_SYSTEM = String.raw`---
description: Nested inference
---

# Syntax

## Term

~~~jtf-syntax
desc: Term
suggest: [e]
grammar:
  - name: var
    desc: Variable
    is: x
    where:
      x: literal
  - name: lambda
    desc: Lambda
    is: '\lambda x : t . e'
    where:
      x: literal
      t: type
      e: term
~~~

## Type

~~~jtf-syntax
desc: Type
suggest: [t]
grammar:
  - name: unit
    desc: Unit
    is: '1'
~~~

# Relations

## Eval

~~~jtf-relation
desc: Eval
is: e_1 \Rightarrow e_2
where:
  e_1: term
  e_2: term
~~~

~~~jtf-rule
? x, e
------------------- [Lam] lam
eval (lambda x (unit) e) e
~~~
`;

const UNKNOWN_CONSTRUCTOR_SYSTEM = ruleSystem(
  String.raw`# Syntax

## Term

~~~jtf-syntax
desc: Term
suggest: [e]
grammar:
  - name: atom
    desc: Atom
    is: 'a'
~~~

`,
  '## Eval',
  'is: e\nwhere:\n  e: term',
  '------------------- [Test] test\neval (unknown (atom))',
);

const SHORT_CONCLUSION_SYSTEM = ruleSystem(
  '',
  '## Eval',
  'is: e_1 \\Rightarrow e_2\nwhere:\n  e_1: term\n  e_2: term',
  '? e\n------------------- [Short] short\neval e',
);

describe('runPipeline none and infix fixity inference', () => {
  it.prop([opsArb])('should infer none fixity when there are no arguments', ops => {
    const { entry, diagnostics } = extractGrammarEntry(ops.join(' '));

    expect(diagnostics).toEqual([]);
    expect(entry).toMatchObject({ fixity: 'none', tex_parts: ops, arguments: [] });
  });

  it.each([1, 2, 3, 4])(
    'should infer none fixity when there are %i arguments and no tex parts',
    count => {
      const ids = argNames(count);

      const { entry, diagnostics } = extractGrammarEntry(ids.join(' '), whereLines(ids));

      expect(diagnostics).toEqual([]);
      expect(entry).toMatchObject({
        fixity: 'none',
        tex_parts: [],
        arguments: expectedArgs(ids),
      });
    },
  );

  it.prop([opsArb])('should infer infix fixity when arguments exceed tex parts by one', ops => {
    const ids = argNames(ops.length + 1);
    const is = ids
      .flatMap((id, index) => (index < ops.length ? [id, ops[index]!] : [id]))
      .join(' ');

    const { entry, diagnostics } = extractGrammarEntry(is, whereLines(ids, true));

    expect(diagnostics).toEqual([]);
    expect(entry).toMatchObject({
      fixity: 'infix',
      tex_parts: ops,
      arguments: expectedArgs(ids, true),
    });
  });
});

describe('runPipeline prefix, postfix, and unbalanced fixity inference', () => {
  it.prop([opsArb])('should infer prefix fixity when tex parts precede equal arguments', ops => {
    const ids = argNames(ops.length);

    const { entry, diagnostics } = extractGrammarEntry([...ops, ...ids].join(' '), whereLines(ids));

    expect(diagnostics).toEqual([]);
    expect(entry).toMatchObject({
      fixity: 'prefix',
      tex_parts: ops,
      arguments: expectedArgs(ids),
    });
  });

  it.prop([opsArb])('should infer postfix fixity when arguments precede equal tex parts', ops => {
    const ids = argNames(ops.length);

    const { entry, diagnostics } = extractGrammarEntry([...ids, ...ops].join(' '), whereLines(ids));

    expect(diagnostics).toEqual([]);
    expect(entry).toMatchObject({
      fixity: 'postfix',
      tex_parts: ops,
      arguments: expectedArgs(ids),
    });
  });

  it.prop([opsArb])('should infer none fixity when tex parts exceed arguments', ops => {
    const ids = argNames(ops.length);
    const texParts = [...ops, ')'];

    const { entry, diagnostics } = extractGrammarEntry(
      [...texParts, ...ids].join(' '),
      whereLines(ids),
    );

    expect(diagnostics).toEqual([]);
    expect(entry).toMatchObject({
      fixity: 'none',
      tex_parts: texParts,
      arguments: expectedArgs(ids),
    });
  });
});

describe('runPipeline grammar part classification', () => {
  it.each([
    [
      'lowercase words missing from where',
      'foo x',
      '      x: item',
      {
        fixity: 'prefix',
        tex_parts: ['foo'],
        arguments: [{ id: 'x', tex: 'x', from: 'item' }],
      },
    ],
    [
      'non-matching tokens even if listed in where',
      'Ax x!',
      "      Ax: item\n      'x!': item",
      { fixity: 'none', tex_parts: ['Ax', 'x!'], arguments: [] },
    ],
    [
      'lowercase constructor names when where is omitted',
      'unit',
      undefined,
      { fixity: 'none', tex_parts: ['unit'], arguments: [] },
    ],
  ])('should treat %s as tex parts', (_label, is, where, expected) => {
    const { entry, diagnostics } = extractGrammarEntry(is, where);

    expect(diagnostics).toEqual([]);
    expect(entry).toMatchObject(expected);
  });

  it('should map where aliases declared with "as" to argument tex names', () => {
    const { entry, diagnostics } = extractGrammarEntry(
      'lhs + rhs',
      `${String.raw`      lhs: item as \alpha`}\n${String.raw`      rhs: item as \beta`}`,
    );

    expect(diagnostics).toEqual([]);
    expect(entry).toMatchObject({
      fixity: 'infix',
      tex_parts: ['+'],
      arguments: [
        { id: 'lhs', tex: String.raw`\alpha`, from: 'item' },
        { id: 'rhs', tex: String.raw`\beta`, from: 'item' },
      ],
    });
  });
});

describe('runPipeline term conversion and rule resolution', () => {
  it('should infer nested constructor categories from matching constructor definitions', () => {
    const { extracted, diagnostics } = extract(NESTED_INFERENCE_SYSTEM);

    expect(diagnostics).toEqual([]);
    expect(extracted.relations.eval?.rules[0]?.patterns.e_1).toEqual({
      is: 'con',
      from: 'term',
      tag: 'lambda',
      args: [
        { is: 'ref', to: 'x' },
        { is: 'con', from: 'type', tag: 'unit', args: [] },
        { is: 'ref', to: 'e' },
      ],
    });
  });

  it('should fall back to the parent declaration category for unknown constructor children', () => {
    const { extracted, diagnostics } = extract(UNKNOWN_CONSTRUCTOR_SYSTEM);

    expect(diagnostics).toEqual([]);
    expect(extracted.relations.eval?.rules[0]?.patterns.e).toEqual({
      is: 'con',
      from: 'term',
      tag: 'unknown',
      args: [{ is: 'con', from: 'term', tag: 'atom', args: [] }],
    });
  });

  it('should omit missing conclusion patterns when a rule has fewer arguments than the relation', () => {
    const { extracted, diagnostics } = extract(SHORT_CONCLUSION_SYSTEM);

    expect(diagnostics).toEqual([]);
    expect(extracted.relations.eval?.rules[0]?.patterns).toEqual({
      e_1: { is: 'ref', to: 'e' },
    });
  });

  it('should ignore rules declared under an undefined relation', () => {
    const markdown =
      '---\ndescription: Missing relation\n---\n\n# Relations\n\n## Ghost\n\n~~~jtf-rule\n? e\n------------------- [Ghost] ghost\nghost e\n~~~\n';

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.relations).toEqual({});
  });
});
