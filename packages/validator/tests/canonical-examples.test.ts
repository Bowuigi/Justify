import { readdirSync } from 'node:fs';
import path from 'node:path';

import {
  listExampleDirs,
  loadQueryJson,
  loadQueryResultJson,
  loadSystemJson,
} from '@justify/test-utils/examples.ts';
import { describe, expect, it } from 'vitest';

const exampleDirs = listExampleDirs();

interface ExampleCase {
  name: string;
  queries: Array<string>;
  results: Array<string>;
}

const exampleCases: Array<ExampleCase> = exampleDirs.map(dir => {
  const entries = readdirSync(dir);
  const queries = entries
    .filter(
      file =>
        file.startsWith('query-') &&
        file.endsWith('.jtf.json') &&
        !file.endsWith('.result.jtf.json'),
    )
    .toSorted();
  const results = entries
    .filter(file => file.startsWith('query-') && file.endsWith('.result.jtf.json'))
    .toSorted();
  return { name: path.basename(dir), queries, results };
});

describe('canonical example oracle validation', () => {
  it.for(exampleCases)('should validate system.jtf.json for $name', ({ name }) => {
    const system = loadSystemJson(name);

    expect(system).toBeAValidSystem();
  });

  const queryCases = exampleCases.flatMap(({ name, queries }) =>
    queries.map(queryFile => ({ name, queryFile })),
  );

  it.for(queryCases)('should validate $queryFile for $name', ({ name, queryFile }) => {
    const system = loadSystemJson(name);
    const query = loadQueryJson(name, queryFile);

    expect(system).toHaveAValidQuery(query);
  });

  const resultCases = exampleCases.flatMap(({ name, results }) =>
    results.map(resultFile => ({ name, resultFile })),
  );

  it.for(resultCases)('should validate $resultFile for $name', ({ name, resultFile }) => {
    const system = loadSystemJson(name);
    const result = loadQueryResultJson(name, resultFile);

    expect(system).toHaveAValidQueryResult(result);
  });
});
