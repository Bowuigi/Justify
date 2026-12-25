import {
  isPrimitiveTagArgument,
  type Derivation,
  type DerivationTerm,
  type Query,
  type QueryResult,
  type System,
  type Term,
  type TexMath,
} from '@justify/core';

import * as Fused from './codegen/fused.ts';
import type { DTLocationPath, ErrorStack, LocationPath, ModuleErrorInfo } from './module-common.ts';

function onTerm(
  errors: ErrorStack<Fused.PushedError>,
  path: LocationPath,
  variables: Record<string, TexMath>,
  literals: Record<string, TexMath>,
  term: Term,
  system: System,
): void {
  switch (term.is) {
    case 'ref': {
      Fused.onTermRef(errors, path, variables, literals, term, system);
      return;
    }
    case 'con': {
      Fused.onTermCon(errors, path, variables, literals, term, system);
      for (const arg of term.args) {
        onTerm(errors, path, variables, literals, arg, system);
      }
      break;
    }
  }
}

interface TermArgumentContext {
  relation: string;
  index: number;
  variables: Record<string, TexMath>;
  literals: Record<string, TexMath>;
}

function validateTermArgument(
  errors: ErrorStack<Fused.PushedError>,
  path: LocationPath,
  term: Term,
  context: TermArgumentContext,
  system: System,
): void {
  if (isPrimitiveTagArgument(context.relation, context.index)) {
    Fused.onPrimitiveTag(errors, path, term, system);
    return;
  }

  onTerm(errors, path, context.variables, context.literals, term, system);
}

function onDerivationTerm(
  errors: ErrorStack<Fused.PushedError>,
  path: DTLocationPath,
  drvTerm: DerivationTerm,
  system: System,
): void {
  switch (drvTerm.is) {
    case 'lit': {
      Fused.onDerivationTermLit(errors, path, drvTerm, system);
      break;
    }
    case 'var': {
      Fused.onDerivationTermVar(errors, path, drvTerm, system);
      break;
    }
    case 'con': {
      Fused.onDerivationTermCon(errors, path, drvTerm, system);
      for (const arg of drvTerm.args) {
        onDerivationTerm(errors, path, arg, system);
      }
      break;
    }
  }
}

function onDerivation(
  errors: ErrorStack<Fused.PushedError>,
  path: DTLocationPath,
  derivation: Derivation,
  system: System,
): void {
  Fused.onDerivation(errors, path, derivation, system);

  for (const [premIx, prem] of derivation.premises.entries()) {
    onDerivation(errors, [...path, 'premises', premIx], prem, system);
  }

  for (const [argIx, arg] of derivation.args.entries()) {
    onDerivationTerm(errors, [...path, 'arguments', argIx], arg, system);
  }
}

// oxlint-disable-next-line max-lines-per-function
export function validateSystem(system: System): Array<ModuleErrorInfo> {
  const errors: Array<Fused.PushedError> = [];

  for (const [syncatId, syncatDef] of Object.entries(system.syntax)) {
    Fused.onSynCat(errors, ['system', 'syntax', syncatId], syncatId, syncatDef, system);
    for (const grammar of syncatDef.grammar) {
      Fused.onGrammar(
        errors,
        ['system', 'syntax', syncatId, 'grammar', grammar.id],
        grammar,
        system,
      );
      for (const arg of grammar.arguments) {
        Fused.onArgument(
          errors,
          ['system', 'syntax', syncatId, 'grammar', grammar.id, 'arguments', arg.id],
          arg,
          system,
        );
      }
    }
  }

  for (const [relId, relDef] of Object.entries(system.relations)) {
    Fused.onRelation(errors, ['system', 'relations', relId], relId, relDef, system);
    for (const arg of relDef.arguments) {
      Fused.onArgument(errors, ['system', 'relations', relId, 'arguments', arg.id], arg, system);
    }
    for (const rule of relDef.rules) {
      Fused.onRule(errors, ['system', 'relations', relId, 'rules', rule.rule.id], rule, system);
      Fused.onIdentifierMap(
        errors,
        ['system', 'relations', relId, 'rules', rule.rule.id, 'literals'],
        rule.literals,
      );
      Fused.onIdentifierMap(
        errors,
        ['system', 'relations', relId, 'rules', rule.rule.id, 'variables'],
        rule.variables,
      );
      Fused.onPatterns(
        errors,
        ['system', 'relations', relId, 'rules', rule.rule.id, 'patterns'],
        relId,
        rule.patterns,
        system,
      );
      for (const [patternVar, patternBody] of Object.entries(rule.patterns)) {
        onTerm(
          errors,
          ['system', 'relations', relId, 'rules', rule.rule.id, 'patterns', patternVar],
          rule.variables,
          rule.literals,
          patternBody,
          system,
        );
      }
      for (const [premiseIx, premise] of rule.premises.entries()) {
        Fused.onPremise(
          errors,
          ['system', 'relations', relId, 'rules', rule.rule.id, 'premises', premiseIx],
          premise,
          system,
        );
        for (const [argIx, arg] of premise.args.entries()) {
          const argPath: LocationPath = [
            'system',
            'relations',
            relId,
            'rules',
            rule.rule.id,
            'premises',
            premiseIx,
            'arguments',
            argIx,
          ];
          validateTermArgument(
            errors,
            argPath,
            arg,
            {
              relation: premise.relation,
              index: argIx,
              variables: rule.variables,
              literals: rule.literals,
            },
            system,
          );
        }
      }
    }
  }
  return errors.map(err => Fused.formatError(err));
}

export function validateQuery(query: Query, system: System): Array<ModuleErrorInfo> {
  const errors: Array<Fused.PushedError> = [];

  Fused.onQuery(errors, ['query'], query, system);
  Fused.onIdentifierMap(errors, ['query', 'literals'], query.literals);
  Fused.onIdentifierMap(errors, ['query', 'variables'], query.variables);

  for (const [argIx, arg] of query.args.entries()) {
    validateTermArgument(
      errors,
      ['query', 'args', argIx],
      arg,
      {
        relation: query.relation,
        index: argIx,
        variables: query.variables,
        literals: query.literals,
      },
      system,
    );
  }

  return errors.map(err => Fused.formatError(err));
}

export function validateQueryResult(
  queryResult: QueryResult,
  system: System,
): Array<ModuleErrorInfo> {
  const errors: Array<Fused.PushedError> = [];

  for (const [solIx, sol] of queryResult.solutions.entries()) {
    for (const [solVarId, solVarDef] of Object.entries(sol.variables)) {
      Fused.onQueryResultSolutionVariableIdentifier(
        errors,
        ['query-result', solIx, 'variables'],
        solVarId,
      );
      onDerivationTerm(errors, ['query-result', solIx, 'variables', solVarId], solVarDef, system);
    }
    for (const [constraintIx, constraint] of sol.constraints.neq.entries()) {
      onDerivationTerm(
        errors,
        ['query-result', solIx, 'constraints', 'neq', constraintIx, 'a'],
        constraint.a,
        system,
      );
      onDerivationTerm(
        errors,
        ['query-result', solIx, 'constraints', 'neq', constraintIx, 'b'],
        constraint.b,
        system,
      );
    }
    for (const [constraintIx, constraint] of sol.constraints.not_con.entries()) {
      onDerivationTerm(
        errors,
        ['query-result', solIx, 'constraints', 'not_con', constraintIx, 'term'],
        constraint.term,
        system,
      );
    }
    if (sol.derivation !== undefined) {
      onDerivation(errors, ['query-result', solIx, 'derivation'], sol.derivation, system);
    }
  }
  return errors.map(err => Fused.formatError(err));
}
