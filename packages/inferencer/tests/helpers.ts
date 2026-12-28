import { fc } from '@fast-check/vitest';
import type {
  Derivation,
  Query,
  QueryResultSolution,
  System,
  Term as CoreTerm,
  TermCon as CoreTermCon,
} from '@justify/core';
import {
  con as coreBuilderCon,
  makeQuery,
  makeRelation as makeCoreRelation,
  makeRule,
  makeSystem,
} from '@justify/test-utils/builders.ts';
import { expect } from 'vitest';

import { AssocArray } from '../assoc-array.ts';
import { performQuery } from '../lib.ts';
import { walkLog, type run, type Term } from '../mk.ts';

export { ref } from '@justify/test-utils/builders.ts';

export type VariableTerm = Extract<Term, { is: 'var' }>;
export type LiteralTerm = Extract<Term, { is: 'lit' }>;
export type ConstructorTerm = Extract<Term, { is: 'con' }>;
export type Solution = ReturnType<typeof run>[number];

export const emptySubst = new AssocArray<VariableTerm, Term>([]);

export function var_(id: string, counter: number): VariableTerm {
  return { is: 'var', id, counter };
}

export function lit(id: string): LiteralTerm {
  return { is: 'lit', id };
}

export function con(from: string, tag: string, args: Array<Term>): ConstructorTerm {
  return { is: 'con', from, tag, args };
}

export function substitution(entries: Array<[VariableTerm, Term]>): AssocArray<VariableTerm, Term> {
  return new AssocArray(entries.map(([key, value]) => ({ key, value })));
}

export function resolveTerm(term: Term, subst: Solution['subst']): Term {
  return walkLog({ rule: '', relation: '', args: [term], premises: [] }, subst).args[0]!;
}

export const varArb: fc.Arbitrary<VariableTerm> = fc
  .record({
    id: fc.constantFrom('a', 'b', 'c', 'd'),
    counter: fc.integer({ min: 0, max: 3 }),
  })
  .map(({ id, counter }) => var_(id, counter));

export const litArb: fc.Arbitrary<LiteralTerm> = fc
  .constantFrom('l0', 'l1', 'l2', 'l3')
  .map(id => lit(id));

export const fromArb: fc.Arbitrary<string> = fc.constantFrom('term', 'value', 'other');

export const tagArb: fc.Arbitrary<string> = fc.constantFrom('zero', 'unit', 'succ', 'pair');

export const conWithArgs = (
  from: string,
  tag: string,
  childArb: fc.Arbitrary<Term>,
): fc.Arbitrary<ConstructorTerm> => {
  if (tag === 'succ') {
    return childArb.map(arg => con(from, tag, [arg]));
  }
  if (tag === 'pair') {
    return fc.tuple(childArb, childArb).map(([left, right]) => con(from, tag, [left, right]));
  }
  return fc.constant(con(from, tag, []));
};

export const groundTermArb: fc.Arbitrary<Term> = fc.letrec<{ term: Term }>(tie => ({
  term: fc.oneof(
    { depthSize: 'small', withCrossShrink: true },
    litArb,
    fc.constant(con('value', 'zero', [])),
    fc.constant(con('term', 'unit', [])),
    fc
      .tuple(fromArb, fc.constantFrom('succ', 'pair'))
      .chain(([from, tag]) => conWithArgs(from, tag, tie('term'))),
  ),
})).term;

export const termArb: fc.Arbitrary<Term> = fc.letrec<{ term: Term }>(tie => ({
  term: fc.oneof(
    { depthSize: 'small', withCrossShrink: true },
    varArb,
    litArb,
    fc.constant(con('value', 'zero', [])),
    fc.constant(con('term', 'unit', [])),
    fc
      .tuple(fromArb, fc.constantFrom('succ', 'pair'))
      .chain(([from, tag]) => conWithArgs(from, tag, tie('term'))),
  ),
})).term;

export const distinctGroundPairArb: fc.Arbitrary<[Term, Term]> = fc.oneof(
  fc.constant<[Term, Term]>([lit('l0'), lit('l1')]),
  fc.constant<[Term, Term]>([lit('l0'), con('value', 'zero', [])]),
  fc.constant<[Term, Term]>([con('value', 'zero', []), con('other', 'zero', [])]),
  fc.constant<[Term, Term]>([con('value', 'zero', []), con('value', 'unit', [])]),
  groundTermArb.map<[Term, Term]>(term => [term, con('value', 'succ', [term])]),
  groundTermArb.map<[Term, Term]>(term => [
    con('value', 'pair', [lit('l0'), term]),
    con('value', 'pair', [lit('l1'), term]),
  ]),
);

export function conContainingVarArb(target: VariableTerm): fc.Arbitrary<ConstructorTerm> {
  return fc.oneof(
    fromArb.map(from => con(from, 'succ', [target])),
    fc.tuple(fromArb, termArb).map(([from, other]) => con(from, 'pair', [target, other])),
    fc.tuple(fromArb, termArb).map(([from, other]) => con(from, 'pair', [other, target])),
    fc
      .tuple(fromArb, fromArb)
      .map(([outerFrom, innerFrom]) => con(outerFrom, 'succ', [con(innerFrom, 'succ', [target])])),
  );
}

export type Relation = System['relations'][string];
export type Rule = Relation['rules'][number];
export type Premise = Rule['premises'][number];

export function coreCon(from: string, tag: string, args: Array<CoreTerm>): CoreTermCon {
  return coreBuilderCon(tag, args, from);
}

export function pair(left: CoreTerm, right: CoreTerm): CoreTermCon {
  return coreCon('value', 'pair', [left, right]);
}

export const zeroValue = coreCon('value', 'zero', []);
export const successorValue = coreCon('value', 'succ', [zeroValue]);

export function valueSystem(description: string, relations: System['relations']): System {
  return makeSystem({
    description,
    syntax: {
      value: {
        description: 'Values',
        suggestions: ['v'],
        grammar: [
          {
            id: 'zero',
            description: 'The zero value',
            tex_parts: ['0'],
            fixity: 'none',
            arguments: [],
          },
          {
            id: 'succ',
            description: 'The successor of a value',
            tex_parts: ['S'],
            fixity: 'prefix',
            arguments: [{ from: 'value', id: 'value', tex: 'v' }],
          },
          {
            id: 'pair',
            description: 'A pair of values',
            tex_parts: ['(', ',', ')'],
            fixity: 'infix',
            arguments: [
              { from: 'value', id: 'left', tex: 'l' },
              { from: 'value', id: 'right', tex: 'r' },
            ],
          },
        ],
      },
    },
    relations,
  });
}

export function query(
  relation: string,
  args: Array<CoreTerm>,
  variables: Array<string> = [],
  overrides: Partial<Query> = {},
): Query {
  return makeQuery({
    relation,
    variables: Object.fromEntries(variables.map(variable => [variable, variable])),
    args,
    ...overrides,
  });
}

export function makeRelation(
  description: string,
  argumentIds: Array<string>,
  rules: Array<Rule>,
): Relation {
  return makeCoreRelation({
    description,
    arguments: argumentIds.map(id => ({ from: 'value', id, tex: id })),
    rules,
  });
}

export function rule(
  id: string,
  variables: Record<string, string>,
  patterns: Record<string, CoreTerm>,
  premises: Array<Premise>,
  overrides: Partial<Rule> = {},
): Rule {
  return makeRule({
    rule: { id, tex: id },
    variables,
    patterns,
    premises,
    ...overrides,
  });
}

export function expectSolutions(
  result: Array<QueryResultSolution> | string,
): Array<QueryResultSolution> {
  expect.assert(
    typeof result !== 'string',
    `Expected query solutions, but execution failed: ${typeof result === 'string' ? result : ''}`,
  );
  return result;
}

export function expectOneSolution(system: System, querySpec: Query): QueryResultSolution {
  const solutions = expectSolutions(performQuery(system, querySpec));
  expect(solutions).toHaveLength(1);
  return solutions[0]!;
}

export function derivationOf(solution: QueryResultSolution): Derivation {
  expect.assert(solution.derivation !== undefined, 'Expected a derivation.');
  return solution.derivation;
}
