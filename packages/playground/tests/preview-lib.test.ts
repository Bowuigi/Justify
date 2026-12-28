import type { System } from '@justify/core';
import { makeRelation, makeRule, makeSystem } from '@justify/test-utils/builders.ts';
import { describe, expect, it } from 'vitest';

import { humanizeIdentifier, previewSections } from '../lib/preview.ts';

const testSystem: System = makeSystem({
  description: 'Starter System, natural numbers',
  relations: {
    add: makeRelation({
      description: 'Add',
      rules: [
        makeRule({ rule: { id: 'base', tex: 'base' } }),
        makeRule({ rule: { id: 'ind', tex: 'ind' } }),
      ],
    }),
    leq: makeRelation({
      description: 'Less or equal',
      rules: [],
    }),
  },
});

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
