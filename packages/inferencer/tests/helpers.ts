import type {
  Derivation,
  Query,
  QueryResultSolution,
  System,
  Term as CoreTerm,
  TermCon as CoreTermCon,
} from '@justify/core';
import { expect } from 'vitest';

import { performQuery } from '../lib.ts';
import type { Term } from '../mk.ts';

export type VariableTerm = Extract<Term, { is: 'var' }>;
export type LiteralTerm = Extract<Term, { is: 'lit' }>;
export type ConstructorTerm = Extract<Term, { is: 'con' }>;

export function var_(id: string, counter: number): VariableTerm {
  return { is: 'var', id, counter };
}

export function lit(id: string): LiteralTerm {
  return { is: 'lit', id };
}

export function con(from: string, tag: string, args: Array<Term>): ConstructorTerm {
  return { is: 'con', from, tag, args };
}

export type Relation = System['relations'][string];
export type Rule = Relation['rules'][number];
export type Premise = Rule['premises'][number];

export function ref(to: string): CoreTerm {
  return { is: 'ref', to };
}

export function coreCon(from: string, tag: string, args: Array<CoreTerm>): CoreTermCon {
  return { is: 'con', from, tag, args };
}

export function pair(left: CoreTerm, right: CoreTerm): CoreTermCon {
  return coreCon('value', 'pair', [left, right]);
}

export function query(
  relation: string,
  args: Array<CoreTerm>,
  variables: Array<string> = [],
): Query {
  return {
    relation,
    max_results: 1,
    variables: Object.fromEntries(variables.map(variable => [variable, variable])),
    literals: {},
    args,
  };
}

export function makeRelation(
  description: string,
  argumentIds: Array<string>,
  rules: Array<Rule>,
): Relation {
  return {
    description,
    tex_parts: [],
    fixity: 'none',
    arguments: argumentIds.map(id => ({ from: 'value', id, tex: id })),
    rules,
  };
}

export function rule(
  id: string,
  variables: Record<string, string>,
  patterns: Record<string, CoreTerm>,
  premises: Array<Premise>,
): Rule {
  return {
    rule: { id, tex: id },
    variables,
    literals: {},
    patterns,
    premises,
  };
}

export function expectSolutions(
  result: Array<QueryResultSolution> | string,
): Array<QueryResultSolution> {
  expect(typeof result).not.toBe('string');
  if (typeof result === 'string') {
    throw new TypeError(`Expected query solutions, but execution failed: ${result}`);
  }
  return result;
}

export function expectOneSolution(system: System, querySpec: Query): QueryResultSolution {
  const solutions = expectSolutions(performQuery(system, querySpec));
  expect(solutions).toHaveLength(1);
  return solutions[0]!;
}

export function derivationOf(solution: QueryResultSolution): Derivation {
  if (solution.derivation === undefined) {
    throw new Error('Expected a derivation.');
  }
  return solution.derivation;
}
