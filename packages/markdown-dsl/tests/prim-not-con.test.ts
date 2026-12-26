import type { Term } from '@justify/core';
import { validateSystem } from '@justify/validator';
import { describe, expect, it } from 'vitest';

import {
  metadataExtension,
  relationMetaExtension,
  relationRuleExtension,
  syntaxExtension,
} from '../extensions.ts';
import { runPipeline, type Extension } from '../mod.ts';

const extensions: Array<Extension> = [
  metadataExtension,
  syntaxExtension,
  relationMetaExtension,
  relationRuleExtension,
];

const SAMPLE = String.raw`---
description: Test system
---

# Syntax

## Bool

~~~jtf-syntax
desc: Boolean
suggest: [b]
grammar:
  - name: 'true'
    desc: 'True'
    is: '\top'
  - name: 'false'
    desc: 'False'
    is: '\bot'
~~~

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
~~~

# Relations

## Value

~~~jtf-relation
desc: Value
is: e
where:
  e: term
~~~

~~~jtf-rule
? e
prim_not_con __TAG__ e
------------------- [Test] test
value e
~~~
`;

function sample(tag: string): string {
  return SAMPLE.replace('__TAG__', tag);
}

function extract(markdown: string): ReturnType<typeof runPipeline> {
  return runPipeline(markdown, '<test>', extensions);
}

function tagArgument(system: ReturnType<typeof extract>['extracted']): Term {
  const premise = system.relations.value?.rules[0]?.premises[0];
  const term = premise?.args[0];
  if (term === undefined) {
    throw new Error('Expected a prim_not_con tag argument');
  }
  return term;
}

describe('runPipeline prim_not_con tag annotations', () => {
  it('should convert an annotated tag to a nullary constructor', () => {
    const markdown = sample('(bool/true)');

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(tagArgument(extracted)).toEqual({
      is: 'con',
      from: 'bool',
      tag: 'true',
      args: [],
    });
    expect(validateSystem(extracted, '<test>')).toEqual([]);
  });

  it('should emit <unknown> for an unannotated tag', () => {
    const markdown = sample('(true)');

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(tagArgument(extracted)).toEqual({
      is: 'con',
      from: '<unknown>',
      tag: 'true',
      args: [],
    });
    expect(validateSystem(extracted, '<test>').map(diagnostic => diagnostic.code)).toEqual(
      expect.arrayContaining(['VI-I', 'ODS-S']),
    );
  });
});
