import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { baseMarkdown, natQueryEqual, natSystem, repoRoot } from './helpers.ts';

interface SpawnResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
}

const cliEntry = path.join(repoRoot, 'packages/cli/main.ts');
const stlcSystem = path.join(repoRoot, 'examples/stlc-unit/system.jtf.json');
const stlcQuerySimple = path.join(repoRoot, 'examples/stlc-unit/query-simple.jtf.json');

let tempDir: string | undefined;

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

beforeEach(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), 'justify-cli-e2e-'));
});

afterEach(async () => {
  if (tempDir !== undefined) {
    await rm(tempDir, { recursive: true, force: true });
    tempDir = undefined;
  }
});

describe('CLI binary end-to-end', () => {
  it('should write machine-readable infer output to stdout and validate it as a query-result', async () => {
    const inferred = await execCli(['infer', '-m', natSystem, natQueryEqual]);
    const resultFile = path.join(tempDir!, 'nat-result.json');
    await writeFile(resultFile, inferred.stdout, { encoding: 'utf8' });

    const validated = await execCli(['validate', 'query-result', natSystem, resultFile]);

    expect(inferred.exitCode).toBe(0);
    expect(inferred.stderr).toBe('');
    expect(validated.exitCode).toBe(0);
    expect(validated.stderr).toBe('');
    expect(validated.stdout.trim()).toBe('All good!');
  });

  it('should convert markdown to a valid system JSON that passes validate system', async () => {
    const extracted = await execCli(['from-markdown', baseMarkdown]);
    const systemFile = path.join(tempDir!, 'base-system.json');
    await writeFile(systemFile, extracted.stdout, { encoding: 'utf8' });

    const validated = await execCli(['validate', 'system', systemFile]);

    expect(extracted.exitCode).toBe(0);
    expect(extracted.stderr).toBe('');
    expect(validated.exitCode).toBe(0);
    expect(validated.stderr).toBe('');
  });

  it('should keep stdout empty and write diagnostics to stderr on failure', async () => {
    const result = await execCli(['validate', 'system', path.join(tempDir!, 'nonexistent.json')]);

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('ENOENT');
  });
});

describe('CLI binary stlc-unit workflows', () => {
  it('should infer stlc-unit query-simple without stderr output', async () => {
    const inferred = await execCli(['infer', '-m', stlcSystem, stlcQuerySimple]);

    expect(inferred.exitCode).toBe(0);
    expect(inferred.stderr).toBe('');
    expect((JSON.parse(inferred.stdout) as { count: number }).count).toBe(1);
  });

  it('should export TeX for stlc-unit without stderr output', async () => {
    const tex = await execCli(['to-tex', stlcSystem]);

    expect(tex.exitCode).toBe(0);
    expect(tex.stderr).toBe('');
    expect(tex.stdout).toContain(String.raw`\newcommand`);
  });
});
