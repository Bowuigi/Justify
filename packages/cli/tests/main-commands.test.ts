import { describe, expect, it } from 'vitest';

import {
  baseMarkdown,
  enoentMessage,
  natQueryEqual,
  natSystem,
  runCli,
  useTempDir,
} from './helpers.ts';

const temp = useTempDir('justify-cli-commands-');

describe('CLI infer output', () => {
  it('should print human-readable solutions separated by newlines', async () => {
    const run = await runCli(['infer', natSystem, natQueryEqual]);

    expect([run.exitCode, run.stderr]).toEqual([0, '']);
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

    expect([run.exitCode, run.stderr]).toEqual([0, '']);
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

    expect([run.exitCode, run.stdout, run.stderr]).toEqual([
      1,
      '',
      'Wrong number of arguments.\nUsage: justify infer [-m] <system-file> <query-file>',
    ]);
  });

  it.each(['system', 'query'] as const)(
    'should fail when the %s file cannot be read',
    async which => {
      const missing = temp.path('missing.json');
      const args =
        which === 'system' ? ['infer', missing, natQueryEqual] : ['infer', natSystem, missing];

      const run = await runCli(args);

      expect([run.exitCode, run.stdout, run.stderr]).toEqual([1, '', enoentMessage(missing)]);
    },
  );
});

describe('CLI infer parse and runtime errors', () => {
  it.each([
    { label: 'system only', badSys: true, badQuery: false },
    { label: 'query only', badSys: false, badQuery: true },
    { label: 'both files', badSys: true, badQuery: true },
  ])('should report parse diagnostics for $label', async ({ badSys, badQuery }) => {
    const badSystemFile = await temp.write('bad-sys.json', '{');
    const badQueryFile = await temp.write('bad-q.json', '{');

    const run = await runCli([
      'infer',
      badSys ? badSystemFile : natSystem,
      badQuery ? badQueryFile : natQueryEqual,
    ]);

    expect([run.exitCode, run.stdout]).toEqual([1, '']);
    if (badSys) expect(run.stderr).toContain(badSystemFile);
    if (badQuery) expect(run.stderr).toContain(badQueryFile);
  });

  it('should print the runtime error to stderr and exit 1 when performQuery fails', async () => {
    const unknownRelQuery = await temp.write(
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

    expect([run.exitCode, run.stdout]).toEqual([1, '']);
    expect(run.stderr).toContain('Fatal error on execution');
  });
});

describe('CLI single-file command errors', () => {
  it.each([
    { cmd: 'to-tex', usage: 'to-tex <system-file>' },
    { cmd: 'from-markdown', usage: 'from-markdown <file.jtf.md>' },
  ])('should fail with usage error for $cmd when given no arguments', async ({ cmd, usage }) => {
    const run = await runCli([cmd]);

    expect([run.exitCode, run.stdout, run.stderr]).toEqual([
      1,
      '',
      `Wrong number of arguments.\nUsage: justify ${usage}`,
    ]);
  });

  it.each([
    { cmd: 'to-tex', file: 'missing.json' },
    { cmd: 'from-markdown', file: 'missing.jtf.md' },
  ])('should fail for $cmd when the input file cannot be read', async ({ cmd, file }) => {
    const missing = temp.path(file);

    const run = await runCli([cmd, missing]);

    expect([run.exitCode, run.stdout, run.stderr]).toEqual([1, '', enoentMessage(missing)]);
  });
});

describe('CLI to-tex', () => {
  it('should print TeX definitions for a valid system file', async () => {
    const run = await runCli(['to-tex', natSystem]);

    expect([run.exitCode, run.stderr]).toEqual([0, '']);
    expect(run.stdout).toContain(String.raw`\newcommand{\jgNumberZero}[0]{0}`);
  });

  it('should report diagnostics when the system file fails JSON parsing', async () => {
    const invalid = await temp.write('invalid.json', '{');

    const run = await runCli(['to-tex', invalid]);

    expect([run.exitCode, run.stdout]).toEqual([1, '']);
    expect(run.stderr).toContain(invalid);
  });
});

describe('CLI from-markdown', () => {
  it('should extract JSON from a valid Markdown DSL file', async () => {
    const run = await runCli(['from-markdown', baseMarkdown]);

    expect([run.exitCode, run.stderr]).toEqual([0, '']);
    const extracted = JSON.parse(run.stdout) as {
      description: string;
      syntax: Record<string, unknown>;
      relations: Record<string, unknown>;
    };
    expect(extracted.description).toBe('Starter System, natural numbers');
    expect(extracted.syntax).toHaveProperty('number');
    expect(extracted.relations).toHaveProperty('add');
  });

  it('should report diagnostics and exit 1 while still printing extracted JSON on invalid markdown', async () => {
    const invalidMd = await temp.write(
      'broken.jtf.md',
      ['# Syntax', '', '```jtf-syntax', 'not: [valid', '```'].join('\n'),
    );

    const run = await runCli(['from-markdown', invalidMd]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(invalidMd);
    expect(JSON.parse(run.stdout)).toBeTypeOf('object');
  });
});
