import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';

import type { Derivation, DerivationTerm, Fixity, System } from '@justify/core';

import { commandOf } from '../lib.ts';

const repositoryRoot = new URL('../../../', import.meta.url);

export async function loadSystem(relativePath: string): Promise<System> {
  const text = await readFile(new URL(relativePath, repositoryRoot), 'utf8');
  return JSON.parse(text) as System;
}

export function gSucc(arg: string): string {
  return commandOf('grammar', 'number_succ', [arg]);
}

export function rJudge(arg: string): string {
  return commandOf('relation', 'judge', [arg]);
}

export function jyTree(rule: string, premises: string, conclusion: string): string {
  return commandOf('system', 'tree', [rule, premises, conclusion]);
}

export function succCon(arg: DerivationTerm): DerivationTerm {
  return { is: 'con', from: 'number', tag: 'succ', args: [arg] };
}

export function leafDerivation(arg: DerivationTerm, rule = 'base'): Derivation {
  return { relation: 'judge', rule, args: [arg], premises: [] };
}

export function createTwoCategorySystem(): System {
  return {
    description: 'Two categories',
    syntax: {
      number: {
        description: 'Natural number',
        suggestions: ['n', 'm'],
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
      },
      bool: {
        description: 'Boolean',
        suggestions: ['b'],
        grammar: [
          { id: 'true', description: 'Truth', tex_parts: ['T'], fixity: 'none', arguments: [] },
        ],
      },
    },
    relations: {},
  };
}

export function createSingleConstructorSystem(options: {
  id: string;
  fixity: Fixity;
  texParts: Array<string>;
  argCount: number;
}): System {
  return {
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
    relations: {},
  };
}

export function createRelationShowcaseSystem(): System {
  const zero = { is: 'con' as const, from: 'item', tag: 'zero', args: [] };
  const refA = { is: 'ref' as const, to: 'a' };
  const refK = { is: 'ref' as const, to: 'k' };
  const refGhost = { is: 'ref' as const, to: 'ghost' };
  const arg = (id: string): { from: string; id: string; tex: string } => ({
    from: 'item',
    id,
    tex: id,
  });
  return {
    description: 'Relation showcase',
    syntax: {
      item: {
        description: 'Item',
        suggestions: ['x'],
        grammar: [
          { id: 'zero', description: 'Zero', tex_parts: ['0'], fixity: 'none', arguments: [] },
        ],
      },
    },
    relations: {
      pair: {
        description: 'Pair description',
        tex_parts: [',', ':'],
        fixity: 'infix',
        arguments: [arg('x'), arg('y'), arg('z')],
        rules: [
          {
            rule: { id: 'first', tex: 'First' },
            variables: { a: 'X' },
            literals: { k: String.raw`\mathsf{k}` },
            patterns: { x: refA, y: refK, z: refGhost },
            premises: [
              { relation: 'prim_neq', args: [refA, refK] },
              { relation: 'prim_not_con', args: [zero, refGhost] },
            ],
          },
          {
            rule: { id: 'second', tex: 'Second' },
            variables: {},
            literals: {},
            patterns: { x: zero, y: zero, z: zero },
            premises: [],
          },
        ],
      },
    },
  };
}

export function createGeneratedSystem(
  categories: Array<string>,
  relations: Array<string>,
  ruleIds: Array<string>,
  fixity: Fixity,
): System {
  return {
    description: 'Generated',
    syntax: Object.fromEntries(
      categories.map(category => [
        category,
        {
          description: category,
          suggestions: [category],
          grammar: [{ id: 'ctor', description: 'ctor', tex_parts: ['c'], fixity, arguments: [] }],
        },
      ]),
    ),
    relations: Object.fromEntries(
      relations.map(relation => [
        relation,
        {
          description: relation,
          tex_parts: ['r'],
          fixity,
          arguments: [],
          rules: ruleIds.map(ruleId => ({
            rule: { id: ruleId, tex: ruleId },
            variables: {},
            literals: {},
            patterns: {},
            premises: [],
          })),
        },
      ]),
    ),
  };
}
