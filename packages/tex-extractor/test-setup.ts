import { expect } from 'vitest';

interface ParsedCommand {
  arity: number;
  body: string;
}

function readBalancedBraceGroup(source: string, openBraceIndex: number): string | undefined {
  if (source[openBraceIndex] !== '{') {
    return undefined;
  }
  let depth = 0;
  for (let i = openBraceIndex; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(openBraceIndex + 1, i);
      }
    }
  }
  return undefined;
}

function findTeXCommand(output: string, command: string): ParsedCommand | undefined {
  const prefix = `\\newcommand{${command}}[`;
  let searchFrom = 0;
  while (searchFrom < output.length) {
    const start = output.indexOf(prefix, searchFrom);
    if (start === -1) {
      return undefined;
    }
    const arityStart = start + prefix.length;
    const arityEnd = output.indexOf(']{', arityStart);
    if (arityEnd === -1) {
      return undefined;
    }
    const arityText = output.slice(arityStart, arityEnd);
    const arity = Number(arityText);
    const body = readBalancedBraceGroup(output, arityEnd + 1);
    if (Number.isInteger(arity) && body !== undefined) {
      return { arity, body };
    }
    searchFrom = arityStart;
  }
  return undefined;
}

expect.extend({
  toDefineTeXCommand(output: string, command: string, arity: number, expectedBody?: string) {
    const found = findTeXCommand(output, command);
    const expected = { arity, ...(expectedBody === undefined ? {} : { body: expectedBody }) };

    if (found === undefined) {
      return {
        pass: false,
        message: () =>
          `Expected output to define ${command}[${arity}]${expectedBody === undefined ? '' : `{${expectedBody}}`}, but command definition was not found.\nOutput:\n${output}`,
      };
    }

    const received =
      expectedBody === undefined
        ? { arity: found.arity }
        : { arity: found.arity, body: found.body };
    const pass =
      found.arity === arity && (expectedBody === undefined || found.body === expectedBody);

    return {
      pass,
      message: () => {
        const diff = this.utils.printDiffOrStringify(expected, received) ?? '';
        if (this.isNot) {
          return `Expected output not to define ${command} matching:\n${diff}`;
        }
        return `Expected output to define ${command} matching:\n${diff}`;
      },
    };
  },
});
