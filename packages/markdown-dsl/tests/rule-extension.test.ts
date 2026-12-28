import { fc, it } from '@fast-check/vitest';
import type { Diagnostic, RichText } from '@justify/core';
import { describe, expect } from 'vitest';

import { relationRuleExtension } from '../extensions.ts';
import type { Block, SystemBlocks } from '../mod.ts';

function makeRuleBlock(contents: string): Block {
  return { type: 'block', language: 'rule', scope: ['relations', 'add'], contents };
}

function errorBlock(message: RichText): SystemBlocks {
  const diagnostic: Diagnostic = {
    source: '',
    origin: 'markdown-dsl',
    message,
    hints: [],
    relatedLocations: [],
  };
  return { type: 'error', diagnostic };
}

const identifierArb = fc.stringMatching(/^[a-z][a-z0-9_]{0,6}$/);
const mathAnnotationArb = fc.constantFrom('x', String.raw`\alpha`, String.raw`\mathsf{k}`, 'x_1');
const idPairArb = fc
  .tuple(identifierArb, fc.option(mathAnnotationArb, { nil: undefined }))
  .map(([id, tex]) => ({
    text: tex === undefined ? id : `${id} as ${tex}`,
    entry: [id, tex ?? id] as const,
  }));

const idMapArb = fc
  .uniqueArray(idPairArb, {
    minLength: 1,
    maxLength: 3,
    selector: pair => pair.entry[0],
  })
  .map(pairs => ({
    text: pairs.map(pair => pair.text).join(', '),
    record: Object.fromEntries(pairs.map(pair => pair.entry)),
  }));

const termArb = identifierArb.map(id => ({ text: id, term: { is: 'ref' as const, to: id } }));
const callArb = fc.tuple(identifierArb, fc.array(termArb, { maxLength: 3 })).map(([rel, args]) => ({
  text: [rel, ...args.map(arg => arg.text)].join(' '),
  call: { rel, args: args.map(arg => arg.term) },
}));

const ruleSpecArb = fc.record({
  variables: fc.option(idMapArb, { nil: undefined }),
  literals: fc.option(idMapArb, { nil: undefined }),
  varsFirst: fc.boolean(),
  premises: fc.array(callArb, { maxLength: 2 }),
  dashes: fc.integer({ min: 1, max: 10 }),
  tex: fc.stringMatching(/^[A-Za-z0-9 _-]{1,10}$/),
  id: identifierArb,
  conclusion: callArb,
});

function formatRule(spec: {
  variables?: { text: string };
  literals?: { text: string };
  varsFirst: boolean;
  premises: Array<{ text: string }>;
  dashes: number;
  tex: string;
  id: string;
  conclusion: { text: string };
}): string {
  const varLine = spec.variables === undefined ? [] : [`? ${spec.variables.text}`];
  const litLine = spec.literals === undefined ? [] : [`% ${spec.literals.text}`];
  const maps = spec.varsFirst ? [...varLine, ...litLine] : [...litLine, ...varLine];
  const header = maps.length > 0 ? `${maps.join('\n')}\n` : '';
  const premises = spec.premises.length > 0 ? `${spec.premises.map(p => p.text).join('\n')}\n` : '';
  return `${header}${premises}${'-'.repeat(spec.dashes)} [${spec.tex}] ${spec.id}\n${spec.conclusion.text}`;
}

describe('relationRuleExtension valid rules and syntax errors', () => {
  it('should parse a valid rule with literal maps and "as" annotations', () => {
    const rule = String.raw`% k as \mathsf{k}, m
? x as \alpha, y
--- [Base] base
add x k y`;

    expect(relationRuleExtension.call(makeRuleBlock(rule))).toEqual([
      {
        type: 'relation_rule',
        relation: 'add',
        rule: { id: 'base', tex: 'Base' },
        variables: { x: String.raw`\alpha`, y: 'y' },
        literals: { k: String.raw`\mathsf{k}`, m: 'm' },
        premises: [],
        conclusion: {
          rel: 'add',
          args: [
            { is: 'ref', to: 'x' },
            { is: 'ref', to: 'k' },
            { is: 'ref', to: 'y' },
          ],
        },
      },
    ]);
  });

  it('should format rule syntax errors with the <code block> grammar source', () => {
    const result = relationRuleExtension.call(makeRuleBlock('not a valid rule'));

    expect(result).toEqual([errorBlock([expect.stringContaining('--> <code block>:1:')])]);
  });
});

describe('relationRuleExtension properties', () => {
  it.prop([ruleSpecArb])('should parse any grammar-aligned rule faithfully', spec => {
    const result = relationRuleExtension.call(makeRuleBlock(formatRule(spec)));

    expect(result).toEqual([
      {
        type: 'relation_rule',
        relation: 'add',
        rule: { id: spec.id, tex: spec.tex },
        variables: spec.variables?.record ?? {},
        literals: spec.literals?.record ?? {},
        premises: spec.premises.map(p => p.call),
        conclusion: spec.conclusion.call,
      },
    ]);
  });

  it.prop([fc.string()])('should never throw when parsing arbitrary rule content', contents => {
    const result = relationRuleExtension.call(makeRuleBlock(contents));

    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(result[0]?.type).toBeOneOf(['relation_rule', 'error']);
  });
});
