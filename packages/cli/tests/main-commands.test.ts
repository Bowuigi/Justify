import { con, makeQuery } from '@justify/test-utils/builders.ts';
import { loadQueryResultJson, loadSystemJson, loadTextFile } from '@justify/test-utils/examples.ts';
import { describe, expect } from 'vitest';

import {
  baseMarkdown,
  cliIt as it,
  enoentMessage,
  natMarkdown,
  natQueryEqual,
  natSystem,
  runCli,
  stlcMarkdown,
  stlcSystem,
} from './helpers.ts';

const exampleSystems = [
  { name: 'nat', systemFile: natSystem, markdownFile: natMarkdown },
  { name: 'stlc-unit', systemFile: stlcSystem, markdownFile: stlcMarkdown },
  { name: 'base-system', markdownFile: baseMarkdown },
] as const;

describe('CLI infer output', () => {
  it('should print human-readable solutions matching the golden file', async () => {
    const run = await runCli(['infer', natSystem, natQueryEqual]);

    expect(run).toSucceedWithStdout(loadTextFile('nat', 'query-equal.txt'));
  });

  it('should print machine-readable QueryResult JSON matching the golden file when -m is passed', async () => {
    const run = await runCli(['infer', '-m', natSystem, natQueryEqual]);

    expect(run).toSucceedWithStdout();
    expect(JSON.parse(run.stdout)).toEqual(loadQueryResultJson('nat', 'equal'));
  });

  it('should handle a 0-solution query in machine-readable mode', async ({ tempDir }) => {
    const zeroResultQuery = await tempDir.write(
      'zero.json',
      JSON.stringify(
        makeQuery({
          relation: 'equal',
          args: [con('zero', [], 'number'), con('succ', [con('zero', [], 'number')], 'number')],
          max_results: 1,
        }),
      ),
    );

    const run = await runCli(['infer', '-m', natSystem, zeroResultQuery]);

    expect(run).toSucceedWithStdout('{"solutions":[],"count":0}\n');
  });

  it('should handle a 0-solution query in human-readable mode', async ({ tempDir }) => {
    const zeroResultQuery = await tempDir.write(
      'zero.json',
      JSON.stringify(
        makeQuery({
          relation: 'equal',
          args: [con('zero', [], 'number'), con('succ', [con('zero', [], 'number')], 'number')],
          max_results: 1,
        }),
      ),
    );

    const run = await runCli(['infer', natSystem, zeroResultQuery]);

    // Suspected bug: runInfer prints console.log('') when solutions is empty, producing a single blank line.
    expect(run).toSucceedWithStdout('\n');
  });
});

describe('CLI infer argument and read errors', () => {
  it.for([
    { label: 'no arguments', args: ['infer'] },
    { label: 'an unknown flag', args: ['infer', '-x', natSystem, natQueryEqual] },
    { label: 'too many arguments', args: ['infer', '-m', natSystem, natQueryEqual, 'extra'] },
  ])('should fail with usage error for $label', async ({ args }) => {
    const run = await runCli(args);

    expect(run).toFailWithUsageError(
      'Wrong number of arguments.\nUsage: justify infer [-m] <system-file> <query-file>',
    );
  });

  it('should fail when the system file cannot be read', async ({ tempDir }) => {
    const missing = tempDir.path('missing.json');

    const run = await runCli(['infer', missing, natQueryEqual]);

    expect(run).toFailWithExactStderr(`${enoentMessage(missing)}\n`);
  });

  it('should fail when the query file cannot be read', async ({ tempDir }) => {
    const missing = tempDir.path('missing.json');

    const run = await runCli(['infer', natSystem, missing]);

    expect(run).toFailWithExactStderr(`${enoentMessage(missing)}\n`);
  });

  it('should fail and report both files when neither can be read', async ({ tempDir }) => {
    const missingSys = tempDir.path('missing-sys.json');
    const missingQuery = tempDir.path('missing-query.json');

    const run = await runCli(['infer', missingSys, missingQuery]);

    expect(run).toFailWithExactStderr(
      `${enoentMessage(missingSys)}\n${enoentMessage(missingQuery)}\n`,
    );
  });
});

describe('CLI infer parse and runtime errors', () => {
  it('should report parse diagnostics for invalid system file only', async ({ tempDir }) => {
    const badSystemFile = await tempDir.write('bad-sys.json', '{');

    const run = await runCli(['infer', badSystemFile, natQueryEqual]);

    expect(run).toFailWithStderr(badSystemFile);
  });

  it('should report parse diagnostics for invalid query file only', async ({ tempDir }) => {
    const badQueryFile = await tempDir.write('bad-q.json', '{');

    const run = await runCli(['infer', natSystem, badQueryFile]);

    expect(run).toFailWithStderr(badQueryFile);
  });

  it('should report parse diagnostics for both invalid files', async ({ tempDir }) => {
    const badSystemFile = await tempDir.write('bad-sys.json', '{');
    const badQueryFile = await tempDir.write('bad-q.json', '{');

    const run = await runCli(['infer', badSystemFile, badQueryFile]);

    expect(run).toFailWithStderr(badSystemFile);
    expect(run.stderr).toContain(badQueryFile);
  });

  it('should print the runtime error to stderr and exit 1 when performQuery fails', async ({
    tempDir,
  }) => {
    const unknownRelQuery = await tempDir.write(
      'unknown-rel.json',
      JSON.stringify(makeQuery({ relation: 'does_not_exist' })),
    );

    const run = await runCli(['infer', natSystem, unknownRelQuery]);

    expect(run).toFailWithStderr('Fatal error on execution');
  });
});

describe('CLI single-file command errors', () => {
  it.for([
    { label: 'to-tex with no args', args: ['to-tex'], usage: 'to-tex <system-file>' },
    {
      label: 'to-tex with extra args',
      args: ['to-tex', natSystem, 'extra'],
      usage: 'to-tex <system-file>',
    },
    {
      label: 'from-markdown with no args',
      args: ['from-markdown'],
      usage: 'from-markdown <file.jtf.md>',
    },
    {
      label: 'from-markdown with extra args',
      args: ['from-markdown', baseMarkdown, 'extra'],
      usage: 'from-markdown <file.jtf.md>',
    },
  ])('should fail with usage error for $label', async ({ args, usage }) => {
    const run = await runCli(args);

    expect(run).toFailWithUsageError(`Wrong number of arguments.\nUsage: justify ${usage}`);
  });

  it.for([
    { cmd: 'to-tex', file: 'missing.json' },
    { cmd: 'from-markdown', file: 'missing.jtf.md' },
  ])(
    'should fail for $cmd when the input file cannot be read',
    async ({ cmd, file }, { tempDir }) => {
      const missing = tempDir.path(file);

      const run = await runCli([cmd, missing]);

      expect(run).toFailWithExactStderr(`${enoentMessage(missing)}\n`);
    },
  );
});

describe('CLI to-tex', () => {
  it.for([
    { name: 'nat', systemFile: natSystem },
    { name: 'stlc-unit', systemFile: stlcSystem },
  ])('should print TeX matching the golden file for $name', async ({ name, systemFile }) => {
    const run = await runCli(['to-tex', systemFile]);

    expect(run).toSucceedWithStdout(loadTextFile(name, 'system.sty'));
  });

  it('should report diagnostics when the system file fails JSON parsing', async ({ tempDir }) => {
    const invalid = await tempDir.write('invalid.json', '{');

    const run = await runCli(['to-tex', invalid]);

    expect(run).toFailWithStderr(invalid);
  });
});

describe('CLI from-markdown', () => {
  it.for(exampleSystems)(
    'should extract JSON matching the golden system for $name',
    async ({ name, markdownFile }) => {
      const run = await runCli(['from-markdown', markdownFile]);

      expect(run).toSucceedWithStdout();
      expect(JSON.parse(run.stdout)).toEqual(loadSystemJson(name));
    },
  );

  it('should report diagnostics and exit 1 while printing partial extracted JSON on invalid markdown', async ({
    tempDir,
  }) => {
    const invalidMd = await tempDir.write(
      'broken.jtf.md',
      ['# Syntax', '', '```jtf-syntax', 'not: [valid', '```'].join('\n'),
    );

    const run = await runCli(['from-markdown', invalidMd]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(invalidMd);
    expect(JSON.parse(run.stdout)).toMatchInlineSnapshot(`
      {
        "description": "",
        "relations": {},
        "syntax": {},
      }
    `);
  });
});
