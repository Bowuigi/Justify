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
  { name: 'metadataExtension', ext: metadataExtension, lang: 'metadata', scope: [], yaml: 'd: [' },
  {
    name: 'relationMetaExtension',
    ext: relationMetaExtension,
    lang: 'relation',
    scope: ['relations', 'add'],
    yaml: 'desc: [',
  },
  {
    name: 'syntaxExtension',
    ext: syntaxExtension,
    lang: 'syntax',
    scope: ['syntax', 'number'],
    yaml: 'grammar: [',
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
});

describe('metadataExtension misplaced scopes', () => {
  it.prop([fc.string()])('should reject a length-1 scope', first => {
    expect(metadataExtension.call(makeBlock('metadata', [first], 'description: ok'))).toEqual([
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
    expect(ext.call(makeBlock(lang, scope, yaml))).toEqual([
      errorBlock([expect.stringContaining('YAMLException')]),
    ]);
  });

  it('should report a YAML error for duplicate keys in metadata', () => {
    const result = metadataExtension.call(
      makeBlock('metadata', [], 'description: first\ndescription: second'),
    );

    expect(result).toEqual([errorBlock([expect.stringContaining('duplicated mapping key')])]);
  });

  it('should report schema errors without hints when no suggestions exist', () => {
    expect(metadataExtension.call(makeBlock('metadata', [], 'description: 42'))).toEqual([
      errorBlock(['expected string, got number'], [], [inPath(['description'])]),
    ]);
  });

  it('should report singular hint when an unexpected property has one suggestion', () => {
    expect(
      metadataExtension.call(makeBlock('metadata', [], 'description: ok\nextra: value')),
    ).toEqual([
      errorBlock(
        ['unexpected properties: "extra"'],
        [['Did you mean ', 'this: ', { style: 'correct', text: 'description' }]],
        [inPath([])],
      ),
    ]);
  });

  it('should report schema errors for invalid syntax blocks', () => {
    expect(syntaxExtension.call(makeBlock('syntax', ['syntax', 'number'], 'desc: Num'))).toEqual([
      errorBlock(['missing required property "suggest"'], [], [inPath([])]),
      errorBlock(['missing required property "grammar"'], [], [inPath([])]),
    ]);
  });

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
});
