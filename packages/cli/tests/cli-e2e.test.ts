import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { makeSystem } from '@justify/test-utils/builders.ts';
import { loadQueryResultJson, loadTextFile } from '@justify/test-utils/examples.ts';
import { describe, expect } from 'vitest';

import {
  baseMarkdown,
  cliIt as it,
  enoentMessage,
  natQueryEqual,
  natSystem,
  repoRoot,
  stlcQuerySimple,
  stlcSystem,
} from './helpers.ts';

interface SpawnResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
}

const cliEntry = path.join(repoRoot, 'packages/cli/main.ts');

async function execCli(args: Array<string>): Promise<SpawnResult> {
  const result = await new Promise<SpawnResult>((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [cliEntry, ...args], {
      cwd: repoRoot,
      env: { ...process.env, NO_COLOR: '1' },
      timeout: 15_000,
      killSignal: 'SIGKILL',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stdoutChunks: Array<Buffer> = [];
    const stderrChunks: Array<Buffer> = [];

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutChunks.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk);
    });
    child.on('error', rejectPromise);
    child.on('close', exitCode => {
      resolvePromise({
        exitCode,
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
      });
    });
  });
  return result;
}

describe('CLI binary end-to-end', () => {
  it('should write machine-readable infer output to stdout and validate it as a query-result', async ({
    tempDir,
  }) => {
    const inferred = await execCli(['infer', '-m', natSystem, natQueryEqual]);
    const resultFile = tempDir.path('nat-result.json');
    await writeFile(resultFile, inferred.stdout, { encoding: 'utf8' });

    const validated = await execCli(['validate', 'query-result', natSystem, resultFile]);

    expect(inferred).toSucceedWithStdout();
    expect(JSON.parse(inferred.stdout)).toEqual(loadQueryResultJson('nat', 'equal'));
    expect(validated).toSucceedWithStdout('All good!\n');
  });

  it('should convert markdown to a valid system JSON that passes validate system', async ({
    tempDir,
  }) => {
    const extracted = await execCli(['from-markdown', baseMarkdown]);
    const systemFile = tempDir.path('base-system.json');
    await writeFile(systemFile, extracted.stdout, { encoding: 'utf8' });

    const validated = await execCli(['validate', 'system', systemFile]);

    expect(extracted).toSucceedWithStdout();
    expect(validated).toSucceedWithStdout('All good!\n');
  });

  it('should keep stdout empty and write diagnostics to stderr on failure', async ({ tempDir }) => {
    const missing = tempDir.path('nonexistent.json');
    const result = await execCli(['validate', 'system', missing]);

    expect(result).toFailWithExactStderr(`${enoentMessage(missing)}\n`);
  });

  it('should report semantic diagnostics for validate system failure', async ({ tempDir }) => {
    const badSystem = makeSystem({
      relations: {
        bad: {
          description: 'Uses an undefined syntax category',
          arguments: [{ id: 'x', from: 'missing_sort', tex: 'x' }],
          fixity: 'none',
          tex_parts: [],
          rules: [],
        },
      },
    });
    const systemFile = await tempDir.write('bad-system.json', JSON.stringify(badSystem));

    const result = await execCli(['validate', 'system', systemFile]);

    expect(result).toFailWithStderr('missing_sort');
  });

  it('should exit 1 with diagnostics on stderr and partial JSON on stdout for invalid markdown', async ({
    tempDir,
  }) => {
    const invalidMd = await tempDir.write(
      'broken.jtf.md',
      ['# Syntax', '', '```jtf-syntax', 'not: [valid', '```'].join('\n'),
    );

    const result = await execCli(['from-markdown', invalidMd]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(invalidMd);
    expect(JSON.parse(result.stdout)).toEqual({
      description: '',
      syntax: {},
      relations: {},
    });
  });
});

describe('CLI binary stlc-unit workflows', () => {
  it('should infer stlc-unit query-simple matching the golden result', async () => {
    const inferred = await execCli(['infer', '-m', stlcSystem, stlcQuerySimple]);

    expect(inferred).toSucceedWithStdout();
    expect(JSON.parse(inferred.stdout)).toEqual(loadQueryResultJson('stlc-unit', 'simple'));
  });

  it('should export TeX for stlc-unit matching the golden file', async () => {
    const tex = await execCli(['to-tex', stlcSystem]);

    expect(tex).toSucceedWithStdout(loadTextFile('stlc-unit', 'system.sty'));
  });
});
