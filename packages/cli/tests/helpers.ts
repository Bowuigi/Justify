import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { stripVTControlCharacters } from 'node:util';

import { exampleDir } from '@justify/test-utils/examples.ts';
import { it as baseIt, onTestFinished, vi } from 'vitest';

export { repoRoot } from '@justify/test-utils/examples.ts';
export const natSystem = path.join(exampleDir('nat'), 'system.jtf.json');
export const natQueryEqual = path.join(exampleDir('nat'), 'query-equal.jtf.json');
export const natMarkdown = path.join(exampleDir('nat'), 'system.jtf.md');
export const stlcSystem = path.join(exampleDir('stlc-unit'), 'system.jtf.json');
export const stlcQuerySimple = path.join(exampleDir('stlc-unit'), 'query-simple.jtf.json');
export const stlcMarkdown = path.join(exampleDir('stlc-unit'), 'system.jtf.md');
export const baseMarkdown = path.join(exampleDir('base-system'), 'system.jtf.md');

export interface StreamSnapshot {
  isTTY: PropertyDescriptor | undefined;
  getColorDepth: PropertyDescriptor | undefined;
}

export interface CliRun {
  exitCode: number | string | null | undefined;
  stdout: string;
  stderr: string;
}

export interface TempDir {
  path: (...parts: Array<string>) => string;
  write: (name: string, content: string) => Promise<string>;
}

export const cliIt = baseIt.extend<{ tempDir: TempDir }>({
  // oxlint-disable-next-line no-empty-pattern
  tempDir: async ({}, use) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'justify-cli-'));
    try {
      await use({
        path: (...parts) => path.join(dir, ...parts),
        write: async (name, content) => {
          const filePath = path.join(dir, name);
          await writeFile(filePath, content, { encoding: 'utf8' });
          return filePath;
        },
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
});

export function enoentMessage(filePath: string): string {
  return `${filePath}, Error: ENOENT: no such file or directory, open '${filePath}'`;
}

function captureStream(stream: NodeJS.WriteStream): StreamSnapshot {
  return {
    isTTY: Object.getOwnPropertyDescriptor(stream, 'isTTY'),
    getColorDepth: Object.getOwnPropertyDescriptor(stream, 'getColorDepth'),
  };
}

function restoreStream(stream: NodeJS.WriteStream, snapshot: StreamSnapshot): void {
  if (snapshot.isTTY === undefined) {
    Reflect.deleteProperty(stream, 'isTTY');
  } else {
    Object.defineProperty(stream, 'isTTY', snapshot.isTTY);
  }
  if (snapshot.getColorDepth === undefined) {
    Reflect.deleteProperty(stream, 'getColorDepth');
  } else {
    Object.defineProperty(stream, 'getColorDepth', snapshot.getColorDepth);
  }
}

export function setColorSupport(stream: NodeJS.WriteStream, enabled: boolean): void {
  const snapshot = captureStream(stream);
  onTestFinished(() => {
    restoreStream(stream, snapshot);
  });
  Object.defineProperty(stream, 'isTTY', { value: enabled, configurable: true });
  Object.defineProperty(stream, 'getColorDepth', {
    value: () => (enabled ? 8 : 1),
    configurable: true,
  });
}

export async function runCli(args: Array<string>): Promise<CliRun> {
  let stdout = '';
  let stderr = '';
  const originalArgv = [...process.argv];
  const originalExitCode = process.exitCode;
  const logSpy = vi.spyOn(globalThis.console, 'log').mockImplementation((value: unknown) => {
    stdout += `${stripVTControlCharacters(String(value))}\n`;
  });
  const errorSpy = vi.spyOn(globalThis.console, 'error').mockImplementation((value: unknown) => {
    stderr += `${stripVTControlCharacters(String(value))}\n`;
  });
  const stderrWriteSpy = vi.spyOn(process.stderr, 'write').mockImplementation(chunk => {
    stderr += stripVTControlCharacters(String(chunk));
    return true;
  });

  try {
    process.argv = ['node', 'justify', ...args];
    Reflect.deleteProperty(process, 'exitCode');
    vi.resetModules();
    await import('../main.ts');

    return {
      exitCode: process.exitCode,
      stdout,
      stderr,
    };
  } finally {
    logSpy.mockRestore();
    errorSpy.mockRestore();
    stderrWriteSpy.mockRestore();
    process.argv = originalArgv;
    if (originalExitCode === undefined) {
      Reflect.deleteProperty(process, 'exitCode');
    } else {
      process.exitCode = originalExitCode;
    }
  }
}
