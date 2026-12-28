import type { DerivationTerm, Fixity, System } from '@justify/core';
import { drvCon, makeSystem } from '@justify/test-utils/builders.ts';

import { commandOf, type TeXScope } from '../lib.ts';

export const gZero: string = commandOf('grammar', 'number_zero', []);
export const zeroCon: DerivationTerm = drvCon('zero', [], 'number');
export const defaultQueryScope: TeXScope = {
  variables: { p: String.raw`\pi`, q: String.raw`\theta` },
  literals: {},
};

export const numberSyntax: System['syntax'][string] = {
  description: 'Natural number',
  suggestions: [],
  grammar: [
    { id: 'zero', description: 'Zero', tex_parts: ['0'], fixity: 'none', arguments: [] },
    {
      id: 'succ',
      description: 'Successor',
      tex_parts: ['S'],
      fixity: 'prefix',
      arguments: [{ from: 'number', id: 'n', tex: 'n' }],
    },
  ],
};

export function createNumberSystem(relations: System['relations'] = {}): System {
  return makeSystem({
    description: 'Test System',
    syntax: { number: numberSyntax },
    relations,
  });
}

export function gSucc(arg: string): string {
  return commandOf('grammar', 'number_succ', [arg]);
}

export function jyTree(rule: string, premises: string, conclusion: string): string {
  return commandOf('system', 'tree', [rule, premises, conclusion]);
}

export function succCon(arg: DerivationTerm): DerivationTerm {
  return drvCon('succ', [arg], 'number');
}

export function createSingleConstructorSystem(options: {
  id: string;
  fixity: Fixity;
  texParts: Array<string>;
  argCount: number;
}): System {
  return makeSystem({
    description: 'Single constructor',
    syntax: {
      item: {
        description: 'Item',
        suggestions: ['x'],
        grammar: [
          {
            id: options.id,
            description: options.id,
            tex_parts: options.texParts,
            fixity: options.fixity,
            arguments: Array.from({ length: options.argCount }, (_, index) => ({
              from: 'item',
              id: `a${index}`,
              tex: `a_${index}`,
            })),
          },
        ],
      },
    },
  });
}
