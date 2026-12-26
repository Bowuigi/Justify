import path from 'node:path';
import process from 'node:process';
import { stripVTControlCharacters } from 'node:util';

import { vi } from 'vitest';

export const repoRoot = path.resolve(import.meta.dirname, '../../..');
export const natSystem = path.join(repoRoot, 'examples/nat/system.json');
export const natQueryEqual = path.join(repoRoot, 'examples/nat/query-equal.json');
export const baseMarkdown = path.join(repoRoot, 'packages/playground/base-system.jtf.md');

export interface StreamSnapshot {
  isTTY: PropertyDescriptor | undefined;
  getColorDepth: PropertyDescriptor | undefined;
}

export interface CliRun {
  exitCode: number | string | null | undefined;
  stdout: string;
  stderr: string;
}

export function captureStream(stream: NodeJS.WriteStream): StreamSnapshot {
  return {
    isTTY: Object.getOwnPropertyDescriptor(stream, 'isTTY'),
    getColorDepth: Object.getOwnPropertyDescriptor(stream, 'getColorDepth'),
  };
}

export function restoreStream(stream: NodeJS.WriteStream, snapshot: StreamSnapshot): void {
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
  Object.defineProperty(stream, 'isTTY', { value: enabled, configurable: true });
  Object.defineProperty(stream, 'getColorDepth', {
    value: () => (enabled ? 8 : 1),
    configurable: true,
  });
}

export async function runCli(args: Array<string>): Promise<CliRun> {
  const stdoutLines: Array<string> = [];
  const stderrLines: Array<string> = [];
  const originalArgv = [...process.argv];
  const originalExitCode = process.exitCode;
  const logSpy = vi.spyOn(globalThis.console, 'log').mockImplementation((value: unknown) => {
    stdoutLines.push(stripVTControlCharacters(String(value)));
  });
  const errorSpy = vi.spyOn(globalThis.console, 'error').mockImplementation((value: unknown) => {
    stderrLines.push(stripVTControlCharacters(String(value)));
  });
  const stderrWriteSpy = vi.spyOn(process.stderr, 'write').mockImplementation(chunk => {
    stderrLines.push(stripVTControlCharacters(String(chunk)));
    return true;
  });

  try {
    process.argv = ['node', 'justify', ...args];
    Reflect.deleteProperty(process, 'exitCode');
    vi.resetModules();
    await import('../main.ts');

    return {
      exitCode: process.exitCode,
      stdout: stdoutLines.join('\n'),
      stderr: stderrLines.join('\n'),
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
