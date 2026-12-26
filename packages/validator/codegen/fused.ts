import type * as T from '@justify/core';

import type * as C from '../module-common.ts';
import * as CAC from '../modules/correct-argument-count.ts';
import * as ODR from '../modules/only-defined-relations.ts';
import * as ODS from '../modules/only-defined-syntax.ts';
import * as PMA from '../modules/pattern-match-arguments.ts';
import * as VI from '../modules/valid-identifiers.ts';

export type PushedError =
  | CAC.PushedError
  | ODR.PushedError
  | ODS.PushedError
  | PMA.PushedError
  | VI.PushedError;

export function onArgument(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  arg: T.Argument,
  system: T.System,
): void {
  ODS.onArgument(errors, path, arg, system);
  VI.onArgument(errors, path, arg, system);
}

export function onDerivation(
  errors: C.ErrorStack<PushedError>,
  path: C.DTLocationPath,
  derivation: T.Derivation,
  system: T.System,
): void {
  VI.onDerivation(errors, path, derivation, system);
}

export function onDerivationTermCon(
  errors: C.ErrorStack<PushedError>,
  path: C.DTLocationPath,
  con: T.DerivationTermCon,
  system: T.System,
): void {
  VI.onDerivationTermCon(errors, path, con, system);
}

export function onDerivationTermLit(
  errors: C.ErrorStack<PushedError>,
  path: C.DTLocationPath,
  lit: T.DerivationTermLit,
  system: T.System,
): void {
  VI.onDerivationTermLit(errors, path, lit, system);
}

export function onDerivationTermVar(
  errors: C.ErrorStack<PushedError>,
  path: C.DTLocationPath,
  termVar: T.DerivationTermVar,
  system: T.System,
): void {
  VI.onDerivationTermVar(errors, path, termVar, system);
}

export function onGrammar(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  grammar: T.SystemSyntaxGrammar,
  system: T.System,
): void {
  VI.onGrammar(errors, path, grammar, system);
}

export function onIdentifierMap(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  idmap: Record<T.Identifier, T.TexMath>,
): void {
  VI.onIdentifierMap(errors, path, idmap);
}

export function onPatterns(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  relationId: T.Identifier,
  patterns: T.SystemRelationRule['patterns'],
  system: T.System,
): void {
  PMA.onPatterns(errors, path, relationId, patterns, system);
  VI.onPatterns(errors, path, relationId, patterns, system);
}

export function onPremise(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  premise: T.SystemRelationRulePremise,
  system: T.System,
): void {
  CAC.onPremise(errors, path, premise, system);
  ODR.onPremise(errors, path, premise, system);
  VI.onPremise(errors, path, premise, system);
}

export function onPrimitiveTag(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  term: T.Term,
  system: T.System,
): void {
  CAC.onPrimitiveTag(errors, path, term, system);
  ODS.onPrimitiveTag(errors, path, term, system);
  VI.onPrimitiveTag(errors, path, term, system);
}

export function onQuery(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  query: T.Query,
  system: T.System,
): void {
  CAC.onQuery(errors, path, query, system);
  ODR.onQuery(errors, path, query, system);
  VI.onQuery(errors, path, query, system);
}

export function onQueryResultSolutionVariableIdentifier(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  identifier: T.Identifier,
): void {
  VI.onQueryResultSolutionVariableIdentifier(errors, path, identifier);
}

export function onRelation(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  relId: T.Identifier,
  relDef: T.SystemRelation,
  system: T.System,
): void {
  ODR.onRelation(errors, path, relId, relDef, system);
  VI.onRelation(errors, path, relId, relDef, system);
}

export function onRule(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  rule: T.SystemRelationRule,
  system: T.System,
): void {
  VI.onRule(errors, path, rule, system);
}

export function onSynCat(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  syncatId: T.Identifier,
  syncatDef: T.SystemSyntax,
  system: T.System,
): void {
  VI.onSynCat(errors, path, syncatId, syncatDef, system);
}

export function onTermCon(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  variables: Record<T.Identifier, T.TexMath>,
  literals: Record<T.Identifier, T.TexMath>,
  term: T.TermCon,
  system: T.System,
): void {
  CAC.onTermCon(errors, path, variables, literals, term, system);
  ODS.onTermCon(errors, path, variables, literals, term, system);
  VI.onTermCon(errors, path, variables, literals, term, system);
}

export function onTermRef(
  errors: C.ErrorStack<PushedError>,
  path: C.LocationPath,
  variables: Record<T.Identifier, T.TexMath>,
  literals: Record<T.Identifier, T.TexMath>,
  term: T.TermRef,
  system: T.System,
): void {
  VI.onTermRef(errors, path, variables, literals, term, system);
}

export function formatError(err: PushedError): C.ModuleErrorInfo {
  switch (err.moduleId) {
    case 'CAC':
      return CAC.formatError(err);
    case 'ODR':
      return ODR.formatError(err);
    case 'ODS':
      return ODS.formatError(err);
    case 'PMA':
      return PMA.formatError(err);
    case 'VI':
      return VI.formatError(err);
  }
}
