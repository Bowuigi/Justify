export type TeXNamespace =
  | 'system'
  | 'grammar'
  | 'relation'
  | 'relationDescription'
  | 'relationRule'
  | 'relationRuleset';

function snakeToCamel(s: string): string {
  return s.replaceAll(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

export function commandOf(
  namespace: TeXNamespace,
  invocation: string,
  args?: Array<string>,
): string {
  const mappings: Record<TeXNamespace, string> = {
    system: 'y',
    grammar: 'g',
    relation: 'r',
    relationDescription: 'rd',
    relationRule: 'rr',
    relationRuleset: 'rrs',
  };
  const renderedArgs = args === undefined ? '' : `{${args.join('}{')}}`;
  return `\\${snakeToCamel(`j${mappings[namespace]}_${invocation}`)}${renderedArgs}`;
}
