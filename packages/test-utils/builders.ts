import type {
  DerivationTerm,
  DerivationTermCon,
  DerivationTermLit,
  DerivationTermVar,
  Diagnostic,
  Query,
  QueryResultSolutionConstraints,
  System,
  SystemRelation,
  SystemRelationRule,
  Term,
  TermCon,
  TermRef,
} from '@justify/core';

export function ref(to: string): TermRef {
  return { is: 'ref', to };
}

export function con(tag: string, args: Array<Term> = [], from = ''): TermCon {
  return { is: 'con', tag, args, from };
}

export function drvLit(id: string): DerivationTermLit {
  return { is: 'lit', id };
}

export function drvVar(id: string, counter = 0): DerivationTermVar {
  return { is: 'var', id, counter };
}

export function drvCon(
  tag: string,
  args: Array<DerivationTerm> = [],
  from = '',
): DerivationTermCon {
  return { is: 'con', tag, args, from };
}

export function emptyConstraints(): QueryResultSolutionConstraints {
  return { neq: [], not_con: [] };
}

export function makeDiagnostic(overrides: Partial<Diagnostic> = {}): Diagnostic {
  return {
    source: 'test.jtf.json',
    origin: 'validator',
    message: ['Test diagnostic'],
    hints: [],
    relatedLocations: [],
    ...overrides,
  };
}

export function makeSystem(overrides: Partial<System> = {}): System {
  return {
    description: '',
    syntax: {},
    relations: {},
    ...overrides,
  };
}

export function makeQuery(overrides: Partial<Query> = {}): Query {
  return {
    relation: 'r',
    args: [],
    literals: {},
    variables: {},
    max_results: 1,
    ...overrides,
  };
}

export function makeRelation(overrides: Partial<SystemRelation> = {}): SystemRelation {
  return {
    description: '',
    arguments: [],
    fixity: 'none',
    tex_parts: [],
    rules: [],
    ...overrides,
  };
}

export function makeRule(overrides: Partial<SystemRelationRule> = {}): SystemRelationRule {
  return {
    rule: { id: 'R', tex: 'R' },
    variables: {},
    literals: {},
    patterns: {},
    premises: [],
    ...overrides,
  };
}
