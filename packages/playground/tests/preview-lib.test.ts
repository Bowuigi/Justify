import type { System } from '@justify/core';
import { describe, expect, it } from 'vitest';

import { humanizeIdentifier, previewSections } from '../lib/preview.ts';

function rule(id: string): System['relations'][string]['rules'][number] {
  return {
    literals: {},
    patterns: {},
    premises: [],
    rule: { id, tex: id },
    variables: {},
  };
}

const testSystem: System = {
  description: 'Starter System, natural numbers',
  relations: {
    add: {
      arguments: [],
      description: 'Add',
      fixity: 'none',
      rules: [rule('base'), rule('ind')],
      tex_parts: [],
    },
    leq: {
      arguments: [],
      description: 'Less or equal',
      fixity: 'none',
      rules: [],
      tex_parts: [],
    },
  },
  syntax: {},
};

describe('humanizeIdentifier', () => {
  it('should capitalize a single word', () => {
    expect(humanizeIdentifier('add')).toBe('Add');
  });

  it('should split snake_case words and capitalize each word', () => {
    expect(humanizeIdentifier('judge_member')).toBe('Judge Member');
  });

  it('should keep digits in an identifier', () => {
    expect(humanizeIdentifier('add2')).toBe('Add2');
    expect(humanizeIdentifier('step_2')).toBe('Step 2');
  });
});

describe('previewSections', () => {
  it('should return Description and Grammar expressions for the base system', () => {
    const sections = previewSections(testSystem);

    expect(sections.description).toBe(String.raw`\jyDescription`);
    expect(sections.grammar).toBe(String.raw`\jyGrammar`);
  });

  it('should return relations in System insertion order', () => {
    const sections = previewSections(testSystem);

    expect(sections.relations.map(relation => relation.id)).toEqual(['add', 'leq']);
  });

  it('should build the add relation header and rules with commandOf', () => {
    const sections = previewSections(testSystem);

    const add = sections.relations[0]!;
    expect(add.header).toBe(String.raw`\jrdAdd`);
    expect(add.rules).toBe(String.raw`\jrrsAdd`);
  });

  it('should mark a relation without rules as hasRules false', () => {
    const sections = previewSections(testSystem);

    expect(sections.relations[0]!.hasRules).toBe(true);
    expect(sections.relations[1]!.hasRules).toBe(false);
  });
});
