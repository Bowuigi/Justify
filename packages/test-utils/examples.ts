import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import {
  queryFromJSONString,
  queryResultFromJSONString,
  systemFromJSONString,
  type LoadResult,
  type Query,
  type QueryResult,
  type System,
} from '@justify/core';

export const repoRoot: string = path.resolve(import.meta.dirname, '../..');
export const examplesRoot: string = path.join(repoRoot, 'examples');
export const goldenTestsRoot: string = path.join(examplesRoot, 'golden-tests');

function compareStrings(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function isDirectory(targetPath: string): boolean {
  try {
    return statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function listSubdirs(rootDir: string, skip?: string): Array<string> {
  if (!existsSync(rootDir)) {
    return [];
  }

  return readdirSync(rootDir)
    .filter(entry => entry !== skip)
    .map(entry => path.join(rootDir, entry))
    .filter(fullPath => isDirectory(fullPath))
    .toSorted(compareStrings);
}

export function listExampleDirs(): Array<string> {
  const direct = listSubdirs(examplesRoot, 'golden-tests');
  const golden = listSubdirs(goldenTestsRoot);
  return [...direct, ...golden];
}

export function exampleDir(name: string): string {
  const directPath = path.join(examplesRoot, name);
  if (isDirectory(directPath)) {
    return directPath;
  }

  const goldenPath = path.join(goldenTestsRoot, name);
  if (isDirectory(goldenPath)) {
    return goldenPath;
  }

  throw new Error(`Example "${name}" not found in ${examplesRoot} or ${goldenTestsRoot}`);
}

function unwrapLoadResult<T>(filePath: string, result: LoadResult<T>): T {
  if (!result.success) {
    throw new Error(`Failed to parse ${filePath}: ${JSON.stringify(result.diagnostics)}`);
  }
  return result.value;
}

function queryBaseName(queryName: string): string {
  let base = queryName;
  if (base.endsWith('.result.jtf.json')) {
    base = base.slice(0, -'.result.jtf.json'.length);
  } else if (base.endsWith('.jtf.json')) {
    base = base.slice(0, -'.jtf.json'.length);
  }
  return base.startsWith('query-') ? base : `query-${base}`;
}

export function loadTextFile(name: string, filename: string): string {
  const filePath = path.join(exampleDir(name), filename);
  return readFileSync(filePath, 'utf8');
}

export function loadExampleMarkdown(name: string): string {
  return loadTextFile(name, 'system.jtf.md');
}

export function loadSystemJson(name: string): System {
  const filePath = path.join(exampleDir(name), 'system.jtf.json');
  const raw = readFileSync(filePath, 'utf8');
  return unwrapLoadResult(filePath, systemFromJSONString(filePath, raw));
}

export function loadQueryJson(name: string, queryName: string): Query {
  const filePath = path.join(exampleDir(name), `${queryBaseName(queryName)}.jtf.json`);
  const raw = readFileSync(filePath, 'utf8');
  return unwrapLoadResult(filePath, queryFromJSONString(filePath, raw));
}

export function loadQueryResultJson(name: string, queryName: string): QueryResult {
  const filePath = path.join(exampleDir(name), `${queryBaseName(queryName)}.result.jtf.json`);
  const raw = readFileSync(filePath, 'utf8');
  return unwrapLoadResult(filePath, queryResultFromJSONString(filePath, raw));
}
