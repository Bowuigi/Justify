import { describe, expect, it } from 'vitest';

import {
  metadataExtension,
  relationMetaExtension,
  relationRuleExtension,
  syntaxExtension,
} from '../extensions.ts';
import { runPipeline, type Extension } from '../mod.ts';

const standardExtensions: Array<Extension> = [
  metadataExtension,
  syntaxExtension,
  relationMetaExtension,
  relationRuleExtension,
];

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

const UNKNOWN_CONSTRUCTOR_SYSTEM = String.raw`---
description: Fallback inference
---

# Syntax

## Term

~~~jtf-syntax
desc: Term
suggest: [e]
grammar:
  - name: atom
    desc: Atom
    is: 'a'
~~~

# Relations

## Eval

~~~jtf-relation
desc: Eval
is: e
where:
  e: term
~~~

~~~jtf-rule
------------------- [Test] test
eval (unknown (atom))
~~~
`;

const SHORT_CONCLUSION_SYSTEM = String.raw`---
description: Short conclusion
---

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
? e
------------------- [Short] short
eval e
~~~
`;

const UNDEFINED_RELATION_SYSTEM = String.raw`---
description: Missing relation
---

# Relations

## Ghost

~~~jtf-rule
? e
------------------- [Ghost] ghost
ghost e
~~~
`;

function syntaxSystem(grammarYaml: string): string {
  return `---\ndescription: Grammar test\n---\n\n# Syntax\n\n## Item\n\n~~~jtf-syntax\ndesc: Item\nsuggest: [x]\ngrammar:\n${grammarYaml}\n~~~\n`;
}

function extract(markdown: string): ReturnType<typeof runPipeline> {
  return runPipeline(markdown, '<test>', standardExtensions);
}

describe('runPipeline fixity inference', () => {
  it('should infer none fixity when there are no arguments', () => {
    const markdown = syntaxSystem("  - name: zero\n    desc: Zero\n    is: '0'");

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.syntax.item?.grammar[0]).toMatchObject({
      fixity: 'none',
      tex_parts: ['0'],
      arguments: [],
    });
  });

  it('should infer none fixity when there are no tex parts', () => {
    const markdown = syntaxSystem(
      '  - name: var\n    desc: Variable\n    is: x\n    where:\n      x: literal',
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.syntax.item?.grammar[0]).toMatchObject({
      fixity: 'none',
      tex_parts: [],
      arguments: [{ id: 'x', tex: 'x', from: 'literal' }],
    });
  });

  it('should infer infix fixity when arguments exceed tex parts by one', () => {
    const markdown = syntaxSystem(
      '  - name: plus\n    desc: Plus\n    is: a + b\n    where:\n      a: item as x\n      b: item',
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.syntax.item?.grammar[0]).toMatchObject({
      fixity: 'infix',
      tex_parts: ['+'],
      arguments: [
        { id: 'a', tex: 'x', from: 'item' },
        { id: 'b', tex: 'b', from: 'item' },
      ],
    });
  });
});

describe('runPipeline prefix, postfix, and unbalanced fixity', () => {
  it('should infer prefix fixity when tex parts appear before equal arguments', () => {
    const markdown = syntaxSystem(
      "  - name: neg\n    desc: Negate\n    is: '- a'\n    where:\n      a: item",
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.syntax.item?.grammar[0]).toMatchObject({
      fixity: 'prefix',
      tex_parts: ['-'],
      arguments: [{ id: 'a', tex: 'a', from: 'item' }],
    });
  });

  it('should infer postfix fixity when arguments appear before equal tex parts', () => {
    const markdown = syntaxSystem(
      '  - name: fact\n    desc: Factorial\n    is: n !\n    where:\n      n: item',
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.syntax.item?.grammar[0]).toMatchObject({
      fixity: 'postfix',
      tex_parts: ['!'],
      arguments: [{ id: 'n', tex: 'n', from: 'item' }],
    });
  });

  it('should infer none fixity when tex parts exceed arguments', () => {
    const markdown = syntaxSystem(
      "  - name: parens\n    desc: Grouped\n    is: '( x )'\n    where:\n      x: item",
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.syntax.item?.grammar[0]).toMatchObject({
      fixity: 'none',
      tex_parts: ['(', ')'],
      arguments: [{ id: 'x', tex: 'x', from: 'item' }],
    });
  });
});

describe('runPipeline grammar part classification', () => {
  it('should treat lowercase words missing from where as tex parts', () => {
    const markdown = syntaxSystem(
      '  - name: labeled\n    desc: Labeled\n    is: foo x\n    where:\n      x: item',
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.syntax.item?.grammar[0]).toMatchObject({
      fixity: 'prefix',
      tex_parts: ['foo'],
      arguments: [{ id: 'x', tex: 'x', from: 'item' }],
    });
  });

  it('should treat non-matching tokens as tex parts even if listed in where', () => {
    const markdown = syntaxSystem(
      "  - name: decorated\n    desc: Decorated\n    is: 'Ax x!'\n    where:\n      Ax: item\n      'x!': item",
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.syntax.item?.grammar[0]).toMatchObject({
      fixity: 'none',
      tex_parts: ['Ax', 'x!'],
      arguments: [],
    });
  });

  it('should keep a lowercase constructor name as a tex part when where is omitted', () => {
    const markdown = syntaxSystem('  - name: unit\n    desc: Unit\n    is: unit');

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(extracted.syntax.item?.grammar[0]).toMatchObject({
      fixity: 'none',
      tex_parts: ['unit'],
      arguments: [],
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
    const { extracted, diagnostics } = extract(UNDEFINED_RELATION_SYSTEM);

    expect(diagnostics).toEqual([]);
    expect(extracted.relations).toEqual({});
  });
});
