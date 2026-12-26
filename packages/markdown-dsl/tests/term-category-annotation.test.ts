import type { System, Term } from '@justify/core';
import { validateSystem } from '@justify/validator';
import { describe, expect, it } from 'vitest';

import { extract } from './helpers.ts';

const LAMBDA_GRAMMAR = String.raw`  - name: lambda
    desc: Lambda
    is: '( x : t )\Rightarrow e'
    where:
      x: literal
      t: type
      e: term
`;

const TYPE_AND_EVAL = String.raw`## Type

~~~jtf-syntax
desc: Type
suggest: [t]
grammar:
  - name: arrow
    desc: Arrow
    is: '( t_1 )\Rightarrow t_2'
    where:
      t_1: type
      t_2: type
~~~

# Relations

## Eval

~~~jtf-relation
desc: Eval
is: e_1 \Rightarrow e_2
where:
  e_1: term
  e_2: term
~~~`;

function evalSample(includeLambda: boolean, rule: string): string {
  const lambda = includeLambda ? LAMBDA_GRAMMAR : '';
  return `---\ndescription: Test system\n---\n\n# Syntax\n\n## Term\n\n~~~jtf-syntax\ndesc: Term\nsuggest: [e]\ngrammar:\n${lambda}  - name: var\n    desc: Variable\n    is: x\n    where:\n      x: literal\n~~~\n\n${TYPE_AND_EVAL}\n\n~~~jtf-rule\n${rule}\n~~~\n`;
}

function primNeqTerm(system: System): Term {
  const premise = system.relations.eval?.rules[0]?.premises[0];
  const term = premise?.args[1];
  if (term === undefined) {
    throw new Error('Expected a prim_neq premise argument');
  }
  return term;
}

function patternFrom(system: System): string {
  const pattern = system.relations.eval?.rules[0]?.patterns.e_1;
  if (pattern?.is !== 'con') {
    throw new Error('Expected a constructor pattern');
  }
  return pattern.from;
}

describe('runPipeline prim_neq syntax category annotations', () => {
  it('should use the explicit category of a prim_neq constructor', () => {
    const markdown = evalSample(
      true,
      '? x, t, e, e_1, e_2\nprim_neq e_1 (term/lambda x t e)\n------------------- [Test] test\neval e_1 e_2',
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(primNeqTerm(extracted)).toEqual({
      is: 'con',
      from: 'term',
      tag: 'lambda',
      args: [
        { is: 'ref', to: 'x' },
        { is: 'ref', to: 't' },
        { is: 'ref', to: 'e' },
      ],
    });
    expect(validateSystem(extracted, '<test>')).toEqual([]);
  });

  it('should emit <unknown> for an unannotated prim_neq constructor', () => {
    const markdown = evalSample(
      true,
      '? x, t, e, e_1, e_2\nprim_neq e_1 (lambda x t e)\n------------------- [Test] test\neval e_1 e_2',
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(primNeqTerm(extracted)).toEqual({
      is: 'con',
      from: '<unknown>',
      tag: 'lambda',
      args: [
        { is: 'ref', to: 'x' },
        { is: 'ref', to: 't' },
        { is: 'ref', to: 'e' },
      ],
    });
    expect(validateSystem(extracted, '<test>').map(diagnostic => diagnostic.code)).toEqual(
      expect.arrayContaining(['VI-I', 'ODS-S']),
    );
  });
});

describe('runPipeline conclusion syntax category annotations', () => {
  it('should honor a defined category annotation outside prim_neq', () => {
    const markdown = evalSample(
      false,
      '? x, t, e_2\n------------------- [Test] test\neval (type/arrow x t) e_2',
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(patternFrom(extracted)).toBe('type');
    expect(validateSystem(extracted, '<test>')).toEqual([]);
  });

  it('should preserve an undefined category annotation outside prim_neq', () => {
    const markdown = evalSample(
      false,
      '? x, t, e_2\n------------------- [Test] test\neval (missing/arrow x t) e_2',
    );

    const { extracted, diagnostics } = extract(markdown);

    expect(diagnostics).toEqual([]);
    expect(patternFrom(extracted)).toBe('missing');
  });
});
