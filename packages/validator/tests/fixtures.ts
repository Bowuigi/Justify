import { fc } from '@fast-check/vitest';
import type {
  Derivation,
  DerivationTerm,
  Diagnostic,
  DiagnosticRelatedLocation,
  Query,
  QueryResult,
  RichText,
  System,
  SystemRelation,
  SystemRelationRule,
  SystemRelationRulePremise,
  Term,
  TermCon,
} from '@justify/core';
import {
  con as baseCon,
  drvCon as baseDrvCon,
  emptyConstraints,
  ref,
} from '@justify/test-utils/builders.ts';

export { drvLit, drvVar, emptyConstraints, ref } from '@justify/test-utils/builders.ts';
export { TEST_SOURCE } from '../test-setup.ts';
import { TEST_SOURCE } from '../test-setup.ts';

export function con(from: string, tag: string, args: Array<Term> = []): TermCon {
  return baseCon(tag, args, from);
}

export function drvCon(
  from: string,
  tag: string,
  args: Array<DerivationTerm> = [],
): DerivationTerm {
  return baseDrvCon(tag, args, from);
}

export const zeroTerm: TermCon = con('value', 'zero');
export const drvZero: DerivationTerm = drvCon('value', 'zero');

export function makeRule(overrides: Partial<SystemRelationRule> = {}): SystemRelationRule {
  return {
    rule: { id: 'base', tex: 'Base' },
    variables: { item: 'v' },
    literals: {},
    patterns: { item: ref('item') },
    premises: [],
    ...overrides,
  };
}

export function makeRelation(overrides: Partial<SystemRelation> = {}): SystemRelation {
  return {
    description: 'Single-argument relation',
    tex_parts: [],
    fixity: 'none',
    arguments: [{ from: 'value', id: 'item', tex: 'v' }],
    rules: [makeRule()],
    ...overrides,
  };
}

export function makeValueSystem(relations: Record<string, SystemRelation> = {}): System {
  return {
    description: 'Minimal system with value syntax',
    syntax: {
      value: {
        description: 'Values',
        suggestions: ['v'],
        grammar: [
          { id: 'zero', description: 'Zero', tex_parts: ['0'], fixity: 'none', arguments: [] },
          {
            id: 'succ',
            description: 'Successor',
            tex_parts: ['S'],
            fixity: 'prefix',
            arguments: [{ from: 'value', id: 'pred', tex: 'v' }],
          },
        ],
      },
    },
    relations,
  };
}

export function makeSystemWithPremises(premises: Array<SystemRelationRulePremise>): System {
  return makeValueSystem({
    check: makeRelation({ rules: [makeRule({ premises })] }),
  });
}

export function makeQuery(overrides: Partial<Query> = {}): Query {
  return {
    relation: 'check',
    args: [ref('item')],
    max_results: 1,
    variables: { item: 'v' },
    literals: {},
    ...overrides,
  };
}

export function makeQueryResult(
  overrides: Partial<QueryResult['solutions'][number]> = {},
): QueryResult {
  return {
    count: 1,
    solutions: [
      {
        variables: {},
        constraints: emptyConstraints(),
        ...overrides,
      },
    ],
  };
}

export function makeDerivation(overrides: Partial<Derivation> = {}): Derivation {
  return {
    relation: 'check',
    rule: 'base',
    args: [drvZero],
    premises: [],
    ...overrides,
  };
}

export function inLoc(path: Array<string | number>): DiagnosticRelatedLocation {
  return { label: 'In', location: { is: 'path', path } };
}

export function conflictsLoc(path: Array<string | number>): DiagnosticRelatedLocation {
  return { label: 'Conflicts with', location: { is: 'path', path } };
}

export function makeFlagSyntax(): System['syntax'][string] {
  return {
    description: 'Flags',
    suggestions: ['b'],
    grammar: [
      { id: 'on', description: 'On', tex_parts: [String.raw`\top`], fixity: 'none', arguments: [] },
    ],
  };
}

export function makePairRelation(overrides: Partial<SystemRelation> = {}): SystemRelation {
  return makeRelation({
    arguments: [
      { from: 'value', id: 'left', tex: 'l' },
      { from: 'value', id: 'right', tex: 'r' },
    ],
    rules: [
      makeRule({
        variables: { left: 'l', right: 'r' },
        patterns: { left: ref('left'), right: ref('right') },
      }),
    ],
    ...overrides,
  });
}

export function expectedDiagnostic(
  code: string,
  message: RichText,
  hints: Array<RichText>,
  location: Array<string | number>,
  sourceOfTruth?: Array<string | number>,
): Partial<Diagnostic> {
  const relatedLocations =
    sourceOfTruth === undefined
      ? [inLoc(location)]
      : [inLoc(location), conflictsLoc(sourceOfTruth)];
  return {
    source: TEST_SOURCE,
    origin: 'validator',
    code,
    message,
    hints,
    relatedLocations,
  };
}

export function invalidIdDiagnostic(
  identifier: string,
  location: Array<string | number>,
): Partial<Diagnostic> {
  return expectedDiagnostic(
    'VI-I',
    ['Improperly formatted identifier ', { style: 'error', text: identifier }],
    [],
    location,
  );
}

export function repeatZero(count: number): Array<Term> {
  return Array.from({ length: count }, () => zeroTerm);
}

export const validIdArb: fc.Arbitrary<string> = fc.stringMatching(/^[a-z][a-z0-9_]*$/, {
  size: '-1',
});

export const invalidIdArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant(''),
  fc.stringMatching(/^[a-z][a-z0-9_]*\n$/, { size: '-1' }),
  fc.constantFrom('α', 'café', 'λ', 'zero_é'),
  fc.stringMatching(/^[A-Z][a-z0-9_]*$/, { size: '-1' }),
  fc.stringMatching(/^[0-9][a-z0-9_]*$/, { size: '-1' }),
  fc.stringMatching(/^_[a-z0-9_]*$/, { size: '-1' }),
  fc.stringMatching(/^[a-z][a-z0-9_]*[-! A-Z][a-z0-9_]*$/, { size: '-1' }),
);
