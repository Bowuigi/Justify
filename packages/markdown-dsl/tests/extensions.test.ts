import { fc, it } from '@fast-check/vitest';
import type { Diagnostic, DiagnosticRelatedLocation, RichText } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  metadataExtension,
  relationMetaExtension,
  relationRuleExtension,
  syntaxExtension,
} from '../extensions.ts';
import type { Block, Extension, SystemBlocks } from '../mod.ts';

fc.configureGlobal({ seed: 2026 });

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

const scopedSpecs = [
  {
    name: 'relationMetaExtension',
    ext: relationMetaExtension,
    lang: 'relation',
    root: 'relations',
    expected: 'Relations > [relation name]',
  },
  {
    name: 'syntaxExtension',
    ext: syntaxExtension,
    lang: 'syntax',
    root: 'syntax',
    expected: 'Syntax > [syntax category]',
  },
  {
    name: 'relationRuleExtension',
    ext: relationRuleExtension,
    lang: 'rule',
    root: 'relations',
    expected: 'Relations > [relation name]',
  },
];

const yamlSpecs = [
  {
    name: 'metadataExtension',
    ext: metadataExtension,
    lang: 'metadata',
    scope: [],
    yaml: 'description: [unclosed',
  },
  {
    name: 'relationMetaExtension',
    ext: relationMetaExtension,
    lang: 'relation',
    scope: ['relations', 'add'],
    yaml: 'desc: [unclosed',
  },
  {
    name: 'syntaxExtension',
    ext: syntaxExtension,
    lang: 'syntax',
    scope: ['syntax', 'number'],
    yaml: 'grammar: [unclosed',
  },
];

describe('built-in extension registration', () => {
  it.each<[string, Extension, Array<string>]>([
    ['metadataExtension', metadataExtension, ['metadata']],
    ['relationMetaExtension', relationMetaExtension, ['relation']],
    ['syntaxExtension', syntaxExtension, ['syntax']],
    ['relationRuleExtension', relationRuleExtension, ['rule']],
  ])('should declare handledLanguages for %s', (_name, ext, expected) => {
    expect(ext.handledLanguages).toEqual(expected);
  });
});

describe('built-in extension valid blocks', () => {
  it('should parse valid top-level metadata', () => {
    const block = makeBlock('metadata', [], 'description: Peano arithmetic');

    expect(metadataExtension.call(block)).toEqual([
      { type: 'metadata', description: 'Peano arithmetic' },
    ]);
  });

  it('should parse valid relation metadata in Relations > [name]', () => {
    const yaml = 'desc: Addition\nis: n + m = k\nwhere:\n  n: number\n  m: number\n  k: number';
    const block = makeBlock('relation', ['relations', 'add'], yaml);

    expect(relationMetaExtension.call(block)).toEqual([
      {
        type: 'relation_meta',
        name: 'add',
        desc: 'Addition',
        is: 'n + m = k',
        where: { n: 'number', m: 'number', k: 'number' },
      },
    ]);
  });
});

describe('built-in extension syntax and rule valid blocks', () => {
  it('should parse valid syntax in Syntax > [category]', () => {
    const yaml =
      "desc: Natural numbers\nsuggest: [n]\ngrammar:\n  - name: zero\n    desc: Zero\n    is: '0'";
    const block = makeBlock('syntax', ['syntax', 'number'], yaml);

    expect(syntaxExtension.call(block)).toEqual([
      {
        type: 'syntax',
        name: 'number',
        desc: 'Natural numbers',
        suggest: ['n'],
        grammar: [{ name: 'zero', desc: 'Zero', is: '0' }],
      },
    ]);
  });

  it('should parse a valid rule in Relations > [name]', () => {
    const block = makeBlock('rule', ['relations', 'add'], '--- [Base] base\nadd (zero)');

    expect(relationRuleExtension.call(block)).toEqual([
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
});

describe('metadataExtension misplaced scopes', () => {
  it.prop([fc.string()])('should reject a length-1 scope', first => {
    const scope = [first];

    expect(metadataExtension.call(makeBlock('metadata', scope, 'description: ok'))).toEqual([
      errorBlock([
        `This code block is misplaced. It should be at the top level, but was found in '${first}'`,
      ]),
    ]);
  });

  it.prop([fc.string(), fc.array(fc.string(), { minLength: 1 })])(
    'should reject a multi-segment scope',
    (first, rest) => {
      const scope = [first, ...rest];

      expect(metadataExtension.call(makeBlock('metadata', scope, 'description: ok'))).toEqual([
        errorBlock([
          `This code block is misplaced. It should be at the top level, but was found in '${scope.join(' > ')}'`,
        ]),
      ]);
    },
  );
});

describe.each(scopedSpecs)('$name misplaced scopes', ({ ext, lang, root, expected }) => {
  it('should reject a depth-1 scope under the expected root', () => {
    expect(ext.call(makeBlock(lang, [root], 'x'))).toEqual([
      errorBlock([
        `This code block is misplaced. It should be in '${expected}', but was found in '${root}'`,
      ]),
    ]);
  });

  it.prop([fc.string(), fc.string(), fc.array(fc.string())])(
    'should reject a scope deeper than depth 2 under the expected root',
    (first, second, rest) => {
      const scope = [root, first, second, ...rest];

      expect(ext.call(makeBlock(lang, scope, 'x'))).toEqual([
        errorBlock([
          `This code block is misplaced. It should be in '${expected}', but was found in '${scope.join(' > ')}'`,
        ]),
      ]);
    },
  );

  it.prop([fc.string().map(prefix => `other-${prefix}`), fc.string()])(
    'should reject a depth-2 scope under another root',
    (wrongRoot, second) => {
      const scope = [wrongRoot, second];

      expect(ext.call(makeBlock(lang, scope, 'x'))).toEqual([
        errorBlock([
          `This code block is misplaced. It should be in '${expected}', but was found in '${scope.join(' > ')}'`,
        ]),
      ]);
    },
  );
});

describe('built-in extension YAML and schema errors', () => {
  it.each(yamlSpecs)('should report YAML syntax errors for $name', ({ ext, lang, scope, yaml }) => {
    const result = ext.call(makeBlock(lang, scope, yaml));

    expect(result).toEqual([errorBlock([expect.stringContaining('YAMLException')])]);
  });

  it('should report schema errors without hints when no suggestions exist', () => {
    const result = metadataExtension.call(makeBlock('metadata', [], 'description: 42'));

    expect(result).toEqual([
      errorBlock(['expected string, got number'], [], [inPath(['description'])]),
    ]);
  });

  it('should report singular hint when an unexpected property has one suggestion', () => {
    const result = metadataExtension.call(
      makeBlock('metadata', [], 'description: ok\nextra: value'),
    );

    expect(result).toEqual([
      errorBlock(
        ['unexpected properties: "extra"'],
        [['Did you mean ', 'this: ', { style: 'correct', text: 'description' }]],
        [inPath([])],
      ),
    ]);
  });

  it('should report schema errors for invalid syntax blocks', () => {
    const result = syntaxExtension.call(makeBlock('syntax', ['syntax', 'number'], 'desc: Num'));

    expect(result).toEqual([
      errorBlock(['missing required property "suggest"'], [], [inPath([])]),
      errorBlock(['missing required property "grammar"'], [], [inPath([])]),
    ]);
  });
});

describe('built-in extension plural hints and rule errors', () => {
  it('should report plural hints when an unexpected property has multiple suggestions', () => {
    const yaml = 'desc: Addition\nis: n\nwhere:\n  n: number\nextra: true';
    const result = relationMetaExtension.call(makeBlock('relation', ['relations', 'add'], yaml));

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

  it('should format rule syntax errors with the <code block> grammar source', () => {
    const result = relationRuleExtension.call(
      makeBlock('rule', ['relations', 'add'], 'not a valid rule'),
    );

    expect(result).toEqual([errorBlock([expect.stringContaining('--> <code block>:1:')])]);
  });

  it.prop([fc.string()])('should never throw when parsing arbitrary rule content', contents => {
    const result = relationRuleExtension.call(makeBlock('rule', ['relations', 'add'], contents));

    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(['relation_rule', 'error']).toContain(result[0]?.type);
  });
});
