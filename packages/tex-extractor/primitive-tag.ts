import type { DerivationTerm, DerivationTermCon, System, Term, TermCon } from '@justify/core';

import { commandOf } from './commands.ts';

const constructorArgumentPlaceholder = '-';

function tagName(term: TermCon | DerivationTermCon): string {
  // Rendered as plain text, so escape `_` as `\_`. `/` and `[a-z0-9]` are safe.
  return `${term.from}/${term.tag}`.replaceAll('_', String.raw`\_`);
}

export function renderPrimitiveTag(
  system: System,
  term: Term | DerivationTerm,
  fallback: string,
): string {
  if (term.is !== 'con') return fallback;

  const grammar = system.syntax[term.from]?.grammar.find(candidate => candidate.id === term.tag);
  if (grammar === undefined) return tagName(term);

  return commandOf(
    'grammar',
    `${term.from}_${term.tag}`,
    grammar.arguments.map(() => constructorArgumentPlaceholder),
  );
}
