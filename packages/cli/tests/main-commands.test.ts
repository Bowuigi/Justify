import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { baseMarkdown, natQueryEqual, natSystem, runCli } from './helpers.ts';

let tempDir: string | undefined;

async function writeTempFile(name: string, content: string): Promise<string> {
  const filePath = path.join(tempDir!, name);
  await writeFile(filePath, content, { encoding: 'utf8' });
  return filePath;
}

beforeEach(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), 'justify-cli-commands-'));
});

afterEach(async () => {
  if (tempDir !== undefined) {
    await rm(tempDir, { recursive: true, force: true });
    tempDir = undefined;
  }
});

describe('CLI infer output', () => {
  it('should print human-readable solutions separated by newlines', async () => {
    const run = await runCli(['infer', natSystem, natQueryEqual]);

    expect(run.exitCode).toBe(0);
    expect(run.stderr).toBe('');
    expect(run.stdout).toBe(
      [
        'Bindings',
        '  p = zero()',
        '  q = zero()',
        'Derivation',
        '[base] equal(zero(), zero())',
        '',
        'Bindings',
        '  p = succ(zero())',
        '  q = succ(zero())',
        'Derivation',
        '[ind] equal(succ(zero()), succ(zero()))',
        '│ [base] equal(zero(), zero())',
        '',
      ].join('\n'),
    );
  });

  it('should print machine-readable QueryResult JSON when -m is passed', async () => {
    const run = await runCli(['infer', '-m', natSystem, natQueryEqual]);

    expect(run.exitCode).toBe(0);
    expect(run.stderr).toBe('');
    const parsed = JSON.parse(run.stdout) as { count: number; solutions: Array<unknown> };
    expect(parsed.count).toBe(2);
    expect(parsed.solutions).toHaveLength(2);
  });
});

describe('CLI infer argument and read errors', () => {
  it.each([
    { label: 'no arguments', args: ['infer'] },
    { label: 'an unknown flag', args: ['infer', '-x', natSystem, natQueryEqual] },
    { label: 'too many arguments', args: ['infer', '-m', natSystem, natQueryEqual, 'extra'] },
  ])('should fail with usage error for $label', async ({ args }) => {
    const run = await runCli(args);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toBe(
      'Wrong number of arguments.\nUsage: justify infer [-m] <system-file> <query-file>',
    );
  });

  it.each(['system', 'query'] as const)(
    'should fail when the %s file cannot be read',
    async which => {
      const missing = path.join(tempDir!, 'missing.json');
      const args =
        which === 'system' ? ['infer', missing, natQueryEqual] : ['infer', natSystem, missing];

      const run = await runCli(args);

      expect(run.exitCode).toBe(1);
      expect(run.stdout).toBe('');
      expect(run.stderr).toBe(
        `${missing}, Error: ENOENT: no such file or directory, open '${missing}'`,
      );
    },
  );
});

describe('CLI infer parse and runtime errors', () => {
  it.each([
    { label: 'system only', badSys: true, badQuery: false },
    { label: 'query only', badSys: false, badQuery: true },
    { label: 'both files', badSys: true, badQuery: true },
  ])('should report parse diagnostics for $label', async ({ badSys, badQuery }) => {
    const badSystemFile = await writeTempFile('bad-sys.json', '{');
    const badQueryFile = await writeTempFile('bad-q.json', '{');
    const args = [
      'infer',
      badSys ? badSystemFile : natSystem,
      badQuery ? badQueryFile : natQueryEqual,
    ];

    const run = await runCli(args);

    expect(run.exitCode).toBe(1);
    if (badSys) expect(run.stderr).toContain(badSystemFile);
    if (badQuery) expect(run.stderr).toContain(badQueryFile);
  });

  it('should print the runtime error to stderr and exit 1 when performQuery fails', async () => {
    const unknownRelQuery = await writeTempFile(
      'unknown-rel.json',
      JSON.stringify({
        variables: {},
        literals: {},
        max_results: 1,
        relation: 'does_not_exist',
        args: [],
      }),
    );

    const run = await runCli(['infer', natSystem, unknownRelQuery]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toContain('Fatal error on execution');
  });
});

describe('CLI to-tex', () => {
  it('should print TeX definitions for a valid system file', async () => {
    const run = await runCli(['to-tex', natSystem]);

    expect(run.exitCode).toBe(0);
    expect(run.stderr).toBe('');
    expect(run.stdout).toContain(String.raw`\newcommand{\jgNumberZero}[0]{0}`);
  });

  it('should fail with usage error when given wrong number of arguments', async () => {
    const run = await runCli(['to-tex']);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toBe('Wrong number of arguments.\nUsage: justify to-tex <system-file>');
  });

  it('should fail when the system file cannot be read', async () => {
    const missing = path.join(tempDir!, 'missing.json');

    const run = await runCli(['to-tex', missing]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(
      `${missing}, Error: ENOENT: no such file or directory, open '${missing}'`,
    );
  });

  it('should report diagnostics when the system file fails JSON parsing', async () => {
    const invalid = await writeTempFile('invalid.json', '{');

    const run = await runCli(['to-tex', invalid]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toContain(invalid);
  });
});

describe('CLI from-markdown', () => {
  it('should extract JSON from a valid Markdown DSL file', async () => {
    const run = await runCli(['from-markdown', baseMarkdown]);

    expect(run.exitCode).toBe(0);
    expect(run.stderr).toBe('');
    const extracted = JSON.parse(run.stdout) as {
      description: string;
      syntax: Record<string, unknown>;
      relations: Record<string, unknown>;
    };
    expect(extracted.description).toBe('Starter System, natural numbers');
    expect(extracted.syntax).toHaveProperty('number');
    expect(extracted.relations).toHaveProperty('add');
  });

  it('should fail with usage error when given wrong number of arguments', async () => {
    const run = await runCli(['from-markdown']);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toBe(
      'Wrong number of arguments.\nUsage: justify from-markdown <file.jtf.md>',
    );
  });

  it('should fail when the markdown file cannot be read', async () => {
    const missing = path.join(tempDir!, 'missing.jtf.md');

    const run = await runCli(['from-markdown', missing]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(
      `${missing}, Error: ENOENT: no such file or directory, open '${missing}'`,
    );
  });

  it('should report diagnostics and exit 1 while still printing extracted JSON on invalid markdown', async () => {
    const invalidMd = await writeTempFile(
      'broken.jtf.md',
      ['# Syntax', '', '```jtf-syntax', 'not: [valid', '```'].join('\n'),
    );

    const run = await runCli(['from-markdown', invalidMd]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(invalidMd);
    expect(JSON.parse(run.stdout)).toBeTypeOf('object');
  });
});
