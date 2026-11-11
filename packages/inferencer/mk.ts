// oxlint-disable max-lines
import type { Term as STerm } from '@justify/core';
import { deepEqual } from 'fast-equals';

/*
  MicroKanren implementation with the following augments:
  - Simple-complete search
  - N-ary conj, disj and fresh by default
  - fresh supports identifiers for variables
  - Occurs check
  - Literal values
  - Checked variables and literals
  - STerm conversions
  - Codegen for SSystem / inference rules (check src/mk-codegen.ts)
  - Derivation tree generation
  - Idempotent substitution transformation
*/
import { AssocArray } from './assoc-array.ts';

// Identifiers and tags are used for rendering, note that equal labels means equal number of args (as they point to global defs)
interface Var {
  is: 'var';
  id: string;
  counter: number;
}
interface Constructor {
  is: 'con';
  from: string;
  tag: string;
  args: Array<Term>;
}
interface Literal {
  is: 'lit';
  id: string;
}
export type Term = Var | Constructor | Literal;

type Substitution = AssocArray<Var, Term>;

interface Constraints {
  neq: Array<{ a: Term; b: Term }>;
  not_con: Array<{ from: string; tag: string; term: Term }>;
}

export interface RuleLog {
  rule: string;
  relation: string;
  args: Array<Term>;
  premises: Array<RuleLog>;
}
interface State {
  subst: Substitution;
  constraints: Constraints;
  log: Array<RuleLog>;
  counter: number;
}

interface ImmatureStream {
  is: 'delayed';
  force: () => Stream;
}
type MatureStream = { is: 'nil' } | { is: 'cons'; solution: State; next: Stream };
type Stream = MatureStream | ImmatureStream;

export type Goal = (st: State) => Stream;

export type VarPool = Record<string, Var>;

class UnboundIdentifierError extends Error {
  public variable: string;
  public variableList: Array<string>;
  public literalList: Array<string>;

  public constructor(variable: string, variableList: Array<string>, literalList: Array<string>) {
    super(`Unbound identifier '${variable}', not a bound variable or literal`);
    this.name = 'UnboundIdentifierError';
    this.variable = variable;
    this.variableList = variableList;
    this.literalList = literalList;
  }
}

export function convertTermWithPool(sterm: STerm, pool: VarPool, literals: Array<string>): Term {
  if (sterm.is === 'ref') {
    if (literals.includes(sterm.to)) {
      return { is: 'lit', id: sterm.to };
    }
    if (sterm.to in pool) {
      return pool[sterm.to]!;
    }
    throw new UnboundIdentifierError(sterm.to, Object.keys(pool), literals);
  } else {
    // Constructor
    return {
      is: 'con',
      from: sterm.from,
      tag: sterm.tag,
      args: sterm.args.map(a => convertTermWithPool(a, pool, literals)),
    };
  }
}

function varEq(a: Var, b: Var): boolean {
  return a.counter === b.counter && a.id === b.id;
}

function walk(term: Term, subst: Substitution): Term {
  if (term.is === 'var') {
    const stepped = subst.lastKey(varN => varEq(term, varN));
    if (stepped === null) return term;
    return walk(stepped, subst);
  }

  return term;
}

// Returns true if the substitution has recursive bindings
function occursCheck(variable: Var, term: Term, subst: Substitution): boolean {
  const steppedTerm = walk(term, subst);
  switch (steppedTerm.is) {
    case 'var': {
      return varEq(variable, steppedTerm);
    }
    case 'con': {
      return steppedTerm.args.some(t => occursCheck(variable, t, subst));
    }
    case 'lit': {
      return false;
    }
  }
}

function extendSubstitution(variable: Var, term: Term, subst: Substitution): Substitution | null {
  if (occursCheck(variable, term, subst)) {
    return null;
  }
  return subst.insert(variable, term);
}

function unify(termA: Term, termB: Term, subst: Substitution): Substitution | null {
  if (termA.is === 'var' && termB.is === 'var' && varEq(termA, termB)) {
    return subst;
  }
  if (termA.is === 'var') {
    return extendSubstitution(termA, termB, subst);
  }
  if (termB.is === 'var') {
    return extendSubstitution(termB, termA, subst);
  }
  if (termA.is === 'lit' && termB.is === 'lit') {
    return termA.id === termB.id ? subst : null;
  }
  if (
    termA.is === 'con' &&
    termB.is === 'con' &&
    termA.from === termB.from &&
    termA.tag === termB.tag
  ) {
    // `unify` and `unifyArray` are mutually recursive
    // oxlint-disable-next-line no-use-before-define
    return unifyArray(termA.args, termB.args, subst);
  }
  return null;
}

/** Assumes termsA and termsB are of the same length */
function unifyArray(
  termsA: Array<Term>,
  termsB: Array<Term>,
  subst: Substitution,
): Substitution | null {
  let oldSubst = subst;
  for (const [ix, term] of termsA.entries()) {
    const newSubst = unify(walk(term, oldSubst), walk(termsB[ix]!, oldSubst), oldSubst);
    if (newSubst === null) return null;
    oldSubst = newSubst;
  }
  return oldSubst;
}

function equalTerms(termA: Term, termB: Term, subst: Substitution): boolean {
  const unifier = unify(walk(termA, subst), walk(termB, subst), subst);
  return deepEqual(unifier?.data, subst.data);
}

function isSubstitutionInconsistent(subst: Substitution, constraints: Constraints): boolean {
  for (const { a, b } of constraints.neq.values()) {
    if (equalTerms(a, b, subst)) return true;
  }
  for (const { from, tag, term } of constraints.not_con.values()) {
    const walked = walk(term, subst);
    if (walked.is === 'con' && walked.from === from && walked.tag === tag) return true;
  }
  return false;
}

//// Stream operations

function appendStream(streamA: Stream, streamB: Stream): Stream {
  switch (streamA.is) {
    case 'nil': {
      return streamB;
    }
    case 'delayed': {
      // Swapped appendStream arguments to make disj fair
      return { is: 'delayed', force: () => appendStream(streamB, streamA.force()) };
    }
    case 'cons': {
      return { is: 'cons', solution: streamA.solution, next: appendStream(streamA.next, streamB) };
    }
  }
}

function appendMapStream(goal: Goal, stream: Stream): Stream {
  switch (stream.is) {
    case 'nil': {
      return stream;
    }
    case 'delayed': {
      return { is: 'delayed', force: () => appendMapStream(goal, stream.force()) };
    }
    case 'cons': {
      return appendStream(goal(stream.solution), appendMapStream(goal, stream.next));
    }
  }
}

function mapStream(stream: Stream, fn: (st: State) => State): Stream {
  switch (stream.is) {
    case 'nil': {
      return stream;
    }
    case 'delayed': {
      return { is: 'delayed', force: () => mapStream(stream.force(), fn) };
    }
    case 'cons': {
      return { is: 'cons', solution: fn(stream.solution), next: mapStream(stream.next, fn) };
    }
  }
}

function pullStream(stream: Stream): MatureStream {
  if (stream.is === 'delayed') {
    return pullStream(stream.force());
  }
  return stream;
}

function takeStream(solutions: number, stream: MatureStream): Array<State> {
  if (stream.is === 'nil' || solutions <= 0) {
    return [];
  }
  if (solutions === 1) {
    return [stream.solution];
  }
  return [stream.solution, ...takeStream(solutions - 1, pullStream(stream.next))];
}

//// Presentation

function walkAll(term: Term, subst: Substitution): Term {
  const stepped = walk(term, subst);

  switch (stepped.is) {
    case 'con': {
      return {
        is: stepped.is,
        from: stepped.from,
        tag: stepped.tag,
        args: stepped.args.map(a => walkAll(a, subst)),
      };
    }
    case 'var': {
      return stepped;
    }
    case 'lit': {
      return stepped;
    }
  }
}

export function toIdempotent(subst: Substitution): Substitution {
  return new AssocArray(subst.data.map(v => ({ key: v.key, value: walkAll(v.value, subst) })));
}

// The substitution should be idempotent for display purposes
export function walkLog(log: RuleLog, subst: Substitution): RuleLog {
  return {
    rule: log.rule,
    relation: log.relation,
    args: log.args.map(a => walkAll(a, subst)),
    premises: log.premises.map(p => walkLog(p, subst)),
  };
}

function hasVariable(term: Term): boolean {
  switch (term.is) {
    case 'var': {
      return true;
    }
    case 'lit': {
      return false;
    }
    case 'con': {
      return term.args.some(a => hasVariable(a));
    }
  }
}

export function cleanConstraints(c: Constraints, subst: Substitution): Constraints {
  return {
    neq: c.neq
      .map(({ a, b }) => ({ a: walkAll(a, subst), b: walkAll(b, subst) }))
      .filter(({ a, b }) => hasVariable(a) || hasVariable(b)),
    not_con: c.not_con
      .map(({ from, tag, term }) => ({ from, tag, term: walkAll(term, subst) }))
      .filter(({ term }) => hasVariable(term)),
  };
}

//// DSL primitives

/// State management

export function fresh(ids: Array<string>, block: (pool: VarPool) => Goal): Goal {
  return (st: State) => {
    const pool: VarPool = {};
    let count = st.counter;
    for (const id of ids) {
      pool[id] = { is: 'var', id, counter: count };
      count++;
    }

    return block(pool)({ ...st, counter: count });
  };
}

export function wrapLogs(rule: string, relation: string, args: Array<Term>, goal: Goal): Goal {
  return (st: State) => {
    // Not isolating the state results in duplicated logs
    const isolatedState = { ...st, log: [] };

    return mapStream(goal(isolatedState), sol => ({
      ...sol,
      log: [...st.log, { rule, relation, args, premises: sol.log }],
    }));
  };
}

// Use this for every relation you expect to be recursive
export function delay(goal: Goal): Goal {
  return (st: State) => ({ is: 'delayed', force: () => goal(st) });
}

export function run(solutions: number, goal: Goal): Array<State> {
  return takeStream(
    solutions,
    pullStream(
      goal({
        subst: new AssocArray([]),
        constraints: { neq: [], not_con: [] },
        log: [],
        counter: 0,
      }),
    ),
  );
}

/// Constraints

export function eq(termA: Term, termB: Term): Goal {
  return (st: State) => {
    const newSubst = unify(walk(termA, st.subst), walk(termB, st.subst), st.subst);

    if (newSubst === null) return { is: 'nil' };
    if (isSubstitutionInconsistent(newSubst, st.constraints)) return { is: 'nil' };

    return {
      is: 'cons',
      solution: { ...st, subst: newSubst },
      next: { is: 'nil' },
    };
  };
}

export function neq(termA: Term, termB: Term): Goal {
  return (st: State) => {
    const constraints: Constraints = {
      ...st.constraints,
      neq: [...st.constraints.neq, { a: termA, b: termB }],
    };

    if (isSubstitutionInconsistent(st.subst, constraints)) return { is: 'nil' };

    return {
      is: 'cons',
      solution: { ...st, constraints },
      next: { is: 'nil' },
    };
  };
}

export function notCon(from: string, tag: string, term: Term): Goal {
  return (st: State) => {
    const constraints: Constraints = {
      ...st.constraints,
      not_con: [...st.constraints.not_con, { from, tag, term }],
    };

    if (isSubstitutionInconsistent(st.subst, constraints)) return { is: 'nil' };

    return {
      is: 'cons',
      solution: { ...st, constraints },
      next: { is: 'nil' },
    };
  };
}

/// Relations and relation combinators

export function disjN(...goals: Array<Goal>): Goal {
  if (goals.length === 0) {
    return (_st: State) => ({ is: 'nil' });
  }
  return goals.reduceRight((prev, cur) => (st: State) => appendStream(cur(st), prev(st)));
}

export function conjN(...goals: Array<Goal>): Goal {
  if (goals.length === 0) {
    return (st: State) => ({ is: 'cons', solution: st, next: { is: 'nil' } });
  }
  return goals.reduceRight((prev, cur) => (st: State) => appendMapStream(prev, cur(st)));
}
