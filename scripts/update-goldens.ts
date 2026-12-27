import { spawnSync } from 'node:child_process';
import { lstat, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const repoRoot = path.resolve(import.meta.dirname, '..');
const cliEntry = path.join(repoRoot, 'packages/cli/main.ts');
const examplesRoot = path.join(repoRoot, 'examples');
const goldenTestsRoot = path.join(examplesRoot, 'golden-tests');

function runCli(args: Array<string>): string {
  const result = spawnSync(process.execPath, [cliEntry, ...args], {
    cwd: repoRoot,
    env: { ...process.env, NO_COLOR: '1' },
    encoding: 'utf8',
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0 || result.stderr.length > 0) {
    throw new Error(`CLI failed for ${args.join(' ')} (exit ${result.status}):\n${result.stderr}`);
  }

  return result.stdout;
}

function isNotFoundError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 'ENOENT';
}

function compareStrings(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function sortStrings(items: Array<string>): Array<string> {
  return [...items].sort(compareStrings);
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await lstat(filePath);
    return true;
  } catch (error) {
    if (isNotFoundError(error)) {
      return false;
    }
    throw error;
  }
}

async function listSystemDirs(rootDir: string, skip?: string): Promise<Array<string>> {
  if (!(await exists(rootDir))) {
    return [];
  }

  const entries = await readdir(rootDir, { withFileTypes: true });
  const candidatePaths = entries
    .filter(entry => entry.name !== skip)
    .map(entry => path.join(rootDir, entry.name));

  const stats = await Promise.all(
    candidatePaths.map(async fullPath => ({ fullPath, info: await stat(fullPath) })),
  );

  return sortStrings(
    stats.filter(({ info }) => info.isDirectory()).map(({ fullPath }) => fullPath),
  );
}

function formatJson(raw: string): string {
  return `${JSON.stringify(JSON.parse(raw), null, 2)}\n`;
}

async function updateSystemDir(dir: string): Promise<void> {
  const systemMd = path.join(dir, 'system.jtf.md');
  const systemJson = path.join(dir, 'system.jtf.json');
  const systemSty = path.join(dir, 'system.sty');

  if (await exists(systemMd)) {
    const jsonOutput = runCli(['from-markdown', systemMd]);
    await writeFile(systemJson, formatJson(jsonOutput), 'utf8');
  }

  if (!(await exists(systemJson))) {
    return;
  }

  const texOutput = runCli(['to-tex', systemJson]);
  await writeFile(systemSty, texOutput, 'utf8');

  const rawEntries = await readdir(dir);
  const queryEntries = sortStrings(
    rawEntries.filter(
      name =>
        name.startsWith('query-') &&
        name.endsWith('.jtf.json') &&
        !name.endsWith('.result.jtf.json'),
    ),
  );

  await Promise.all(
    queryEntries.map(async name => {
      const baseName = name.slice(0, -'.jtf.json'.length);
      const queryPath = path.join(dir, name);
      const resultJsonPath = path.join(dir, `${baseName}.result.jtf.json`);
      const resultTxtPath = path.join(dir, `${baseName}.txt`);

      const machineOutput = runCli(['infer', '-m', systemJson, queryPath]);
      const textOutput = runCli(['infer', systemJson, queryPath]);

      await Promise.all([
        writeFile(resultJsonPath, formatJson(machineOutput), 'utf8'),
        writeFile(resultTxtPath, textOutput, 'utf8'),
      ]);
    }),
  );
}

async function main(): Promise<void> {
  const exampleDirs = await listSystemDirs(examplesRoot, 'golden-tests');
  const goldenDirs = await listSystemDirs(goldenTestsRoot);

  const allDirs = [...exampleDirs, ...goldenDirs];
  await Promise.all(
    allDirs.map(async dir => {
      const rel = path.relative(repoRoot, dir);
      process.stdout.write(`--- Updating goldens for ${rel} ---\n`);
      await updateSystemDir(dir);
    }),
  );
}

await main();
