import { fc, it } from '@fast-check/vitest';
import type { Diagnostic, DiagnosticRelatedLocation, RichText } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  metadataExtension,
  relationMetaExtension,
  relationRuleExtension,
  syntaxExtension,
} from '../extensions.ts';
import type { Block, SystemBlocks } from '../mod.ts';

function makeBlock(language: string, scope: Array<string>, contents: string): Block {
  return { type: 'block', language, scope, contents };
}

function inPath(path: Array<string | number>): DiagnosticRelatedLocation {
  return { label: 'In', location: { is: 'path', path } };
}

function errorBlock(
  message: RichText,
  hints: Array<RichText> = [],
  relatedLocations: Array<DiagnosticRelatedLocation> = [],
): SystemBlocks {
  const diagnostic: Diagnostic = {
    source: '',
    origin: 'markdown-dsl',
    message,
    hints,
    relatedLocations,
  };
  return { type: 'error', diagnostic };
}

describe('metadataExtension valid and misplaced blocks', () => {
  it('should parse valid top-level metadata', () => {
    const block = makeBlock('metadata', [], 'description: Peano arithmetic');

    const result = metadataExtension.call(block);

    expect(result).toEqual([{ type: 'metadata', description: 'Peano arithmetic' }]);
  });

  it('should reject a misplaced metadata block with joined scope path', () => {
    const block = makeBlock('metadata', ['syntax', 'number'], 'description: Test');

    const result = metadataExtension.call(block);

    expect(result).toEqual([
      errorBlock([
        "This code block is misplaced. It should be at the top level, but was found in 'syntax > number'",
      ]),
    ]);
  });

  it.prop([fc.array(fc.string(), { minLength: 1 })])(
    'should reject any non-empty scope for metadata blocks',
    scope => {
      const block = makeBlock('metadata', scope, 'description: ok');

      const result = metadataExtension.call(block);

      expect(result).toEqual([
        errorBlock([
          `This code block is misplaced. It should be at the top level, but was found in '${scope.join(' > ')}'`,
        ]),
      ]);
    },
  );
});

describe('metadataExtension errors', () => {
  it('should report YAML syntax errors', () => {
    const block = makeBlock('metadata', [], 'description: [unclosed');

    const result = metadataExtension.call(block);

    expect(result).toEqual([errorBlock([expect.stringContaining('YAMLException')])]);
  });

  it('should report schema errors without hints when no suggestions exist', () => {
    const block = makeBlock('metadata', [], 'description: 42');

    const result = metadataExtension.call(block);

    expect(result).toEqual([
      errorBlock(['expected string, got number'], [], [inPath(['description'])]),
    ]);
  });

  it('should report singular hint when an unexpected property has one suggestion', () => {
    const block = makeBlock('metadata', [], 'description: ok\nextra: value');

    const result = metadataExtension.call(block);

    expect(result).toEqual([
      errorBlock(
        ['unexpected properties: "extra"'],
        [['Did you mean ', 'this: ', { style: 'correct', text: 'description' }]],
        [inPath([])],
      ),
    ]);
  });
});

describe('relationMetaExtension', () => {
  it('should parse valid relation metadata in Relations > [name]', () => {
    const yaml = 'desc: Addition\nis: n + m = k\nwhere:\n  n: number\n  m: number\n  k: number';
    const block = makeBlock('relation', ['relations', 'add'], yaml);

    const result = relationMetaExtension.call(block);

    expect(result).toEqual([
      {
        type: 'relation_meta',
        name: 'add',
        desc: 'Addition',
        is: 'n + m = k',
        where: { n: 'number', m: 'number', k: 'number' },
      },
    ]);
  });

  it('should reject a relation block with wrong scope depth under relations', () => {
    const block = makeBlock('relation', ['relations'], 'desc: Addition');

    const result = relationMetaExtension.call(block);

    expect(result).toEqual([
      errorBlock([
        "This code block is misplaced. It should be in 'Relations > [relation name]', but was found in 'relations'",
      ]),
    ]);
  });

  it('should reject a relation block at depth 2 outside relations', () => {
    const block = makeBlock('relation', ['syntax', 'add'], 'desc: Addition');

    const result = relationMetaExtension.call(block);

    expect(result).toEqual([
      errorBlock([
        "This code block is misplaced. It should be in 'Relations > [relation name]', but was found in 'syntax > add'",
      ]),
    ]);
  });
});

describe('relationMetaExtension errors', () => {
  it('should report YAML syntax errors for relation blocks', () => {
    const block = makeBlock('relation', ['relations', 'add'], 'desc: [unclosed');

    const result = relationMetaExtension.call(block);

    expect(result).toEqual([errorBlock([expect.stringContaining('YAMLException')])]);
  });

  it('should report plural hints when an unexpected property has multiple suggestions', () => {
    const yaml = 'desc: Addition\nis: n\nwhere:\n  n: number\nextra: true';
    const block = makeBlock('relation', ['relations', 'add'], yaml);

    const result = relationMetaExtension.call(block);

    expect(result).toEqual([
      errorBlock(
        ['unexpected properties: "extra"'],
        [
          [
            'Did you mean ',
            'any of those: ',
            { style: 'correct', text: 'desc' },
            ', ',
            { style: 'correct', text: 'is' },
            ' or ',
            { style: 'correct', text: 'where' },
          ],
        ],
        [inPath([])],
      ),
    ]);
  });
});

describe('syntaxExtension', () => {
  it('should parse valid syntax in Syntax > [category]', () => {
    const yaml =
      "desc: Natural numbers\nsuggest: [n]\ngrammar:\n  - name: zero\n    desc: Zero\n    is: '0'";
    const block = makeBlock('syntax', ['syntax', 'number'], yaml);

    const result = syntaxExtension.call(block);

    expect(result).toEqual([
      {
        type: 'syntax',
        name: 'number',
        desc: 'Natural numbers',
        suggest: ['n'],
        grammar: [{ name: 'zero', desc: 'Zero', is: '0' }],
      },
    ]);
  });

  it('should reject a syntax block with wrong scope depth under syntax', () => {
    const block = makeBlock('syntax', ['syntax', 'number', 'extra'], 'desc: Num');

    const result = syntaxExtension.call(block);

    expect(result).toEqual([
      errorBlock([
        "This code block is misplaced. It should be in 'Syntax > [syntax category]', but was found in 'syntax > number > extra'",
      ]),
    ]);
  });

  it('should reject a syntax block at depth 2 outside syntax', () => {
    const block = makeBlock('syntax', ['relations', 'number'], 'desc: Num');

    const result = syntaxExtension.call(block);

    expect(result).toEqual([
      errorBlock([
        "This code block is misplaced. It should be in 'Syntax > [syntax category]', but was found in 'relations > number'",
      ]),
    ]);
  });
});

describe('syntaxExtension errors', () => {
  it('should report YAML syntax errors for syntax blocks', () => {
    const block = makeBlock('syntax', ['syntax', 'number'], 'grammar: [unclosed');

    const result = syntaxExtension.call(block);

    expect(result).toEqual([errorBlock([expect.stringContaining('YAMLException')])]);
  });

  it('should report schema errors for invalid syntax blocks', () => {
    const block = makeBlock('syntax', ['syntax', 'number'], 'desc: Num');

    const result = syntaxExtension.call(block);

    expect(result).toEqual([
      errorBlock(['missing required property "suggest"'], [], [inPath([])]),
      errorBlock(['missing required property "grammar"'], [], [inPath([])]),
    ]);
  });
});

describe('relationRuleExtension', () => {
  it('should parse a valid rule in Relations > [name]', () => {
    const block = makeBlock('rule', ['relations', 'add'], '--- [Base] base\nadd (zero)');

    const result = relationRuleExtension.call(block);

    expect(result).toEqual([
      {
        type: 'relation_rule',
        relation: 'add',
        rule: { id: 'base', tex: 'Base' },
        variables: {},
        literals: {},
        premises: [],
        conclusion: { rel: 'add', args: [{ is: 'con', from: undefined, tag: 'zero', args: [] }] },
      },
    ]);
  });

  it('should reject a rule block with wrong scope depth under relations', () => {
    const block = makeBlock('rule', ['relations'], '--- [Base] base\nadd (zero)');

    const result = relationRuleExtension.call(block);

    expect(result).toEqual([
      errorBlock([
        "This code block is misplaced. It should be in 'Relations > [relation name]', but was found in 'relations'",
      ]),
    ]);
  });

  it('should reject a rule block at depth 2 outside relations', () => {
    const block = makeBlock('rule', ['syntax', 'add'], '--- [Base] base\nadd (zero)');

    const result = relationRuleExtension.call(block);

    expect(result).toEqual([
      errorBlock([
        "This code block is misplaced. It should be in 'Relations > [relation name]', but was found in 'syntax > add'",
      ]),
    ]);
  });
});

describe('relationRuleExtension errors', () => {
  it('should format rule syntax errors with the <code block> grammar source', () => {
    const block = makeBlock('rule', ['relations', 'add'], 'not a valid rule');

    const result = relationRuleExtension.call(block);

    expect(result).toEqual([errorBlock([expect.stringContaining('--> <code block>:1:')])]);
  });

  it.prop([fc.string()])('should never throw when parsing arbitrary rule content', contents => {
    const block = makeBlock('rule', ['relations', 'add'], contents);

    const result = relationRuleExtension.call(block);

    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(['relation_rule', 'error']).toContain(result[0]?.type);
  });
});
