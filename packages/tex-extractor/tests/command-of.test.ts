import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import { commandOf, type TeXNamespace } from '../lib.ts';

const allNamespaces: ReadonlyArray<TeXNamespace> = [
  'system',
  'grammar',
  'relation',
  'relationDescription',
  'relationRule',
  'relationRuleset',
];

const namespacePrefixes: Readonly<Record<TeXNamespace, string>> = {
  system: 'y',
  grammar: 'g',
  relation: 'r',
  relationDescription: 'rd',
  relationRule: 'rr',
  relationRuleset: 'rrs',
};

const namespaceExamples: ReadonlyArray<readonly [TeXNamespace, string, string]> = [
  ['system', 'grammar', String.raw`\jyGrammar`],
  ['system', 'description', String.raw`\jyDescription`],
  ['grammar', 'number_succ', String.raw`\jgNumberSucc`],
  ['relation', 'add', String.raw`\jrAdd`],
  ['relationDescription', 'judge_member', String.raw`\jrdJudgeMember`],
  ['relationRule', 'judge_base', String.raw`\jrrJudgeBase`],
  ['relationRuleset', 'add', String.raw`\jrrsAdd`],
];

const snakeWordArbitrary = fc.stringMatching(/^[a-z]+$/);
const snakeIdentifierArbitrary = fc
  .array(snakeWordArbitrary, { minLength: 1, maxLength: 4 })
  .map(parts => parts.join('_'));
const braceFreeArgArbitrary = fc.stringMatching(/^[a-zA-Z0-9 +\-=]*$/);

describe('commandOf', () => {
  it.each(namespaceExamples)('should return %s %s as %s', (namespace, invocation, expected) => {
    expect(commandOf(namespace, invocation)).toBe(expected);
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
});

describe('commandOf properties', () => {
  it.prop([fc.constantFrom(...allNamespaces), snakeIdentifierArbitrary])(
    'should emit a backslash control sequence without underscores for snake_case identifiers',
    (ns, identifier) => {
      const command = commandOf(ns, identifier);

      expect(command.startsWith(`\\j${namespacePrefixes[ns]}`)).toBe(true);
      expect(command.slice(1)).toMatch(/^[a-zA-Z]+$/);
    },
  );

  it.prop([snakeIdentifierArbitrary])(
    'should produce distinct commands for distinct namespaces given the same identifier',
    identifier => {
      const commands = allNamespaces.map(ns => commandOf(ns, identifier));

      expect(new Set(commands).size).toBe(allNamespaces.length);
    },
  );

  it.prop([
    fc.constantFrom(...allNamespaces),
    snakeIdentifierArbitrary,
    fc.array(braceFreeArgArbitrary),
  ])('should emit one brace group per argument when args are provided', (ns, identifier, args) => {
    const command = commandOf(ns, identifier, args);
    const expectedSuffix = args.length === 0 ? '{}' : args.map(arg => `{${arg}}`).join('');

    expect(command).toBe(`${commandOf(ns, identifier)}${expectedSuffix}`);
  });
});
