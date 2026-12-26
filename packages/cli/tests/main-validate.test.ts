import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { natQueryEqual, natSystem, runCli } from './helpers.ts';

let tempDir: string | undefined;

async function writeTempFile(name: string, content: string): Promise<string> {
  const filePath = path.join(tempDir!, name);
  await writeFile(filePath, content, { encoding: 'utf8' });
  return filePath;
}

function validNatResult(): Record<string, unknown> {
  return { count: 0, solutions: [] };
}

beforeEach(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), 'justify-cli-validate-'));
});

afterEach(async () => {
  if (tempDir !== undefined) {
    await rm(tempDir, { recursive: true, force: true });
    tempDir = undefined;
  }
});

describe('CLI subcommand dispatch', () => {
  it('should fail with usage error when no subcommand is given', async () => {
    const run = await runCli([]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(
      'No subcommand given.\nUsage: justify {validate|infer|to-tex|from-markdown} ...',
    );
  });

  it('should fail with usage error for an unknown subcommand', async () => {
    const run = await runCli(['bogus']);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(
      "Unknown command 'bogus'.\nUsage: justify {validate|infer|to-tex|from-markdown} ...",
    );
  });

  it('should fail with usage error when validate has no format specifier', async () => {
    const run = await runCli(['validate']);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toBe(
      'Wrong number of arguments.\nUsage: justify validate {system|query|query-result} filenames...',
    );
  });

  it('should fail with usage error when validate receives an unknown format specifier', async () => {
    const run = await runCli(['validate', 'bogus']);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toBe(
      "Unknown format specifier 'bogus'.\nUsage: justify validate {system|query|query-result} filenames...",
    );
  });
});

describe('CLI validate system', () => {
  it('should succeed and print All good! for a valid system file', async () => {
    const run = await runCli(['validate', 'system', natSystem]);

    expect(run.exitCode).toBe(0);
    expect(run.stdout).toBe('All good!');
    expect(run.stderr).toBe('');
  });

  it('should fail with usage error when given wrong number of arguments', async () => {
    const run = await runCli(['validate', 'system']);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toBe('Wrong number of arguments.\nUsage: justify validate system <file>');
  });

  it('should fail with read error when the system file does not exist', async () => {
    const missing = path.join(tempDir!, 'missing.json');

    const run = await runCli(['validate', 'system', missing]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(
      `${missing}, Error: ENOENT: no such file or directory, open '${missing}'`,
    );
  });

  it('should fail with diagnostics for invalid JSON content', async () => {
    const invalid = await writeTempFile('invalid.json', '{not json');

    const run = await runCli(['validate', 'system', invalid]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toContain(invalid);
  });
});

describe('CLI validate query inputs', () => {
  it('should succeed and print All good! for a valid system and query', async () => {
    const run = await runCli(['validate', 'query', natSystem, natQueryEqual]);

    expect(run.exitCode).toBe(0);
    expect(run.stdout).toBe('All good!');
    expect(run.stderr).toBe('');
  });

  it('should fail with usage error when given wrong number of arguments', async () => {
    const run = await runCli(['validate', 'query', natSystem]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toBe(
      'Wrong number of arguments.\nUsage: justify validate query <system-file> <query-file>',
    );
  });

  it('should fail with exit code 1 when system file cannot be read', async () => {
    const missing = path.join(tempDir!, 'missing-system.json');

    const run = await runCli(['validate', 'query', missing, natQueryEqual]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(
      `${missing}, Error: ENOENT: no such file or directory, open '${missing}'`,
    );
  });

  it('should fail with exit code 1 when query file cannot be read', async () => {
    const missing = path.join(tempDir!, 'missing-query.json');

    const run = await runCli(['validate', 'query', natSystem, missing]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(
      `${missing}, Error: ENOENT: no such file or directory, open '${missing}'`,
    );
  });
});

describe('CLI validate query diagnostics', () => {
  it('should report diagnostics when only the system file fails JSON parsing', async () => {
    const badSystem = await writeTempFile('bad-system.json', '{');

    const run = await runCli(['validate', 'query', badSystem, natQueryEqual]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(badSystem);
  });

  it('should report diagnostics when only the query file fails JSON parsing', async () => {
    const badQuery = await writeTempFile('bad-query.json', '{');

    const run = await runCli(['validate', 'query', natSystem, badQuery]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(badQuery);
  });

  it('should report diagnostics from both files when both fail JSON parsing', async () => {
    const badSystem = await writeTempFile('bad-sys.json', '{');
    const badQuery = await writeTempFile('bad-q.json', '{');

    const run = await runCli(['validate', 'query', badSystem, badQuery]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(badSystem);
    expect(run.stderr).toContain(badQuery);
  });

  it('should report semantic diagnostics for an invalid query against a valid system', async () => {
    const badQuery = await writeTempFile(
      'unknown-rel.json',
      JSON.stringify({
        variables: {},
        literals: {},
        max_results: 1,
        relation: 'nonexistent',
        args: [],
      }),
    );

    const run = await runCli(['validate', 'query', natSystem, badQuery]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toContain('nonexistent');
  });
});

describe('CLI validate query-result inputs', () => {
  it('should succeed and print All good! for a valid system and query result', async () => {
    const resultFile = await writeTempFile('valid-result.json', JSON.stringify(validNatResult()));

    const run = await runCli(['validate', 'query-result', natSystem, resultFile]);

    expect(run.exitCode).toBe(0);
    expect(run.stdout).toBe('All good!');
    expect(run.stderr).toBe('');
  });

  it('should fail with usage error when given wrong number of arguments', async () => {
    const run = await runCli(['validate', 'query-result', natSystem]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toBe(
      'Wrong number of arguments.\nUsage: justify validate query-result <system-file> <query-result-file>',
    );
  });

  it('should fail with exit code 1 when system file cannot be read', async () => {
    const missing = path.join(tempDir!, 'missing-sys.json');
    const resultFile = await writeTempFile('res.json', JSON.stringify(validNatResult()));

    const run = await runCli(['validate', 'query-result', missing, resultFile]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(
      `${missing}, Error: ENOENT: no such file or directory, open '${missing}'`,
    );
  });

  it('should fail with exit code 1 when query-result file cannot be read', async () => {
    const missing = path.join(tempDir!, 'missing-res.json');

    const run = await runCli(['validate', 'query-result', natSystem, missing]);

    expect(run.exitCode).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe(
      `${missing}, Error: ENOENT: no such file or directory, open '${missing}'`,
    );
  });
});

describe('CLI validate query-result diagnostics', () => {
  it('should report diagnostics when only the system file fails JSON parsing', async () => {
    const badSystem = await writeTempFile('bad-sys.json', '{');
    const resultFile = await writeTempFile('res.json', JSON.stringify(validNatResult()));

    const run = await runCli(['validate', 'query-result', badSystem, resultFile]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(badSystem);
  });

  it('should report diagnostics when only the query-result file fails JSON parsing', async () => {
    const badResult = await writeTempFile('bad-res.json', '{');

    const run = await runCli(['validate', 'query-result', natSystem, badResult]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(badResult);
  });

  it('should report diagnostics from both files when both fail JSON parsing', async () => {
    const badSystem = await writeTempFile('bad-sys.json', '{');
    const badResult = await writeTempFile('bad-res.json', '{');

    const run = await runCli(['validate', 'query-result', badSystem, badResult]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(badSystem);
    expect(run.stderr).toContain(badResult);
  });

  it('should report semantic diagnostics for an invalid query result', async () => {
    const body = {
      count: 1,
      solutions: [
        {
          variables: { 'bad id!': { is: 'var', id: 'x', counter: 0 } },
          constraints: { neq: [], not_con: [] },
        },
      ],
    };
    const invalidResult = await writeTempFile('bad-semantic-res.json', JSON.stringify(body));
    const systemFile = await writeTempFile('nat.json', await readFile(natSystem, 'utf8'));

    const run = await runCli(['validate', 'query-result', systemFile, invalidResult]);

    expect([run.exitCode, run.stdout]).toEqual([1, '']);
    expect(run.stderr).toContain(invalidResult);
  });
});
