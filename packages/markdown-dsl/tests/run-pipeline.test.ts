import { fc, it } from '@fast-check/vitest';
import { validateSystem } from '@justify/validator';
import { describe, expect } from 'vitest';

import {
  metadataExtension,
  relationMetaExtension,
  relationRuleExtension,
  syntaxExtension,
} from '../extensions.ts';
import { runPipeline, type Extension } from '../mod.ts';

const standardExtensions: Array<Extension> = [
  metadataExtension,
  syntaxExtension,
  relationMetaExtension,
  relationRuleExtension,
];

const NATURAL_NUMBERS = String.raw`---
description: Starter System, natural numbers
---

#   Syntax

##  Number

Standard natural numbers defined by zero and a successor.

~~~jtf-syntax
desc: Natural number
suggest: [n, m, k]
grammar:
  - name: zero
    desc: Number zero
    is: '0'
  - name: succ
    desc: Successor function
    is: S n
    where:
      n: number
~~~

# RELATIONS

## ADD

~~~jtf-relation
desc: Natural number addition
is: n + m = k
where:
  n: number
  m: number
  k: number
~~~

~~~jtf-rule
? x

-------------- [Base] base
add x (zero) x
~~~

~~~ts
const ignored = 1;
~~~
`;

const markdownChunk = fc.oneof(
  fc.constant('\n'),
  fc.constant('---'),
  fc.string().map(text => `# ${text}`),
  fc.string().map(text => `## ${text}`),
  fc.string().map(text => `---\ndescription: ${text}\n---`),
  fc
    .tuple(
      fc.constantFrom('metadata', 'syntax', 'relation', 'rule', 'custom', 'unknown'),
      fc.string(),
    )
    .map(([lang, body]) => `\`\`\`jtf-${lang}\n${body}\n\`\`\``),
  fc.string().map(body => `\`\`\`ts\n${body}\n\`\`\``),
  fc.string(),
);

const markdownArbitrary = fc.array(markdownChunk).map(chunks => chunks.join('\n'));

describe('runPipeline extraction', () => {
  it('should extract a valid system and normalize heading case and whitespace', () => {
    const { extracted, diagnostics } = runPipeline(
      NATURAL_NUMBERS,
      'nat.jtf.md',
      standardExtensions,
    );

    expect(diagnostics).toEqual([]);
    expect(extracted.description).toBe('Starter System, natural numbers');
    expect(extracted.syntax.number).toEqual({
      description: 'Natural number',
      suggestions: ['n', 'm', 'k'],
      grammar: [
        {
          id: 'zero',
          description: 'Number zero',
          fixity: 'none',
          tex_parts: ['0'],
          arguments: [],
        },
        {
          id: 'succ',
          description: 'Successor function',
          fixity: 'prefix',
          tex_parts: ['S'],
          arguments: [{ id: 'n', tex: 'n', from: 'number' }],
        },
      ],
    });
    expect(extracted.relations.add?.fixity).toBe('infix');
    expect(validateSystem(extracted, 'nat.jtf.md')).toEqual([]);
  });
});

describe('runPipeline heading scope', () => {
  it('should start with an empty scope when a depth-2 heading appears before depth-1', () => {
    const markdown = '---\ndescription: Test\n---\n\n## Only\n\n~~~jtf-spy\nx\n~~~\n';
    let capturedScope: Array<string> = [];
    const spyExtension: Extension = {
      handledLanguages: ['spy'],
      call(input) {
        capturedScope = input.scope;
        return [];
      },
    };

    const { diagnostics } = runPipeline(markdown, 'heading.jtf.md', [
      metadataExtension,
      spyExtension,
    ]);

    expect(diagnostics).toEqual([]);
    expect(capturedScope).toEqual(['only']);
  });

  it('should trim leading and trailing whitespace decoded from heading entities', () => {
    const markdown =
      '---\ndescription: Test\n---\n\n# &#32;Relations&#32;\n\n## &#32;MyRel&#32;\n\n~~~jtf-spy\nx\n~~~\n';
    let capturedScope: Array<string> = [];
    const spyExtension: Extension = {
      handledLanguages: ['spy'],
      call(input) {
        capturedScope = input.scope;
        return [];
      },
    };

    const { diagnostics } = runPipeline(markdown, 'heading.jtf.md', [
      metadataExtension,
      spyExtension,
    ]);

    expect(diagnostics).toEqual([]);
    expect(capturedScope).toEqual(['relations', 'myrel']);
  });
});

describe('runPipeline diagnostics', () => {
  it('should report missing metadata when a document has no YAML frontmatter', () => {
    const markdown = '# Syntax\n\nSome text without frontmatter.\n';

    const { extracted, diagnostics } = runPipeline(markdown, 'empty.jtf.md', standardExtensions);

    expect(extracted.description).toBe('');
    expect(diagnostics).toEqual([
      {
        source: 'empty.jtf.md',
        origin: 'markdown-dsl',
        message: ['No metadata provided at the start of the document'],
        hints: [],
        relatedLocations: [{ label: 'In', location: { is: 'line-span', start: 1, end: 1 } }],
      },
    ]);
  });

  it('should attach the frontmatter line span and preserve extension relatedLocations', () => {
    const markdown = '---\ndescription: 123\n---\n';

    const { diagnostics } = runPipeline(markdown, 'bad-meta.jtf.md', standardExtensions);

    expect(diagnostics).toEqual([
      {
        source: 'bad-meta.jtf.md',
        origin: 'markdown-dsl',
        message: ['expected string, got number'],
        hints: [],
        relatedLocations: [
          { label: 'In', location: { is: 'path', path: ['description'] } },
          { label: 'In', location: { is: 'line-span', start: 1, end: 3 } },
        ],
      },
    ]);
  });
});

describe('runPipeline block diagnostics', () => {
  it('should report an unknown extension language with the code block line span', () => {
    const markdown = '---\ndescription: Test\n---\n\n~~~jtf-custom\nhello\n~~~\n';

    const { diagnostics } = runPipeline(markdown, 'unknown.jtf.md', standardExtensions);

    expect(diagnostics).toEqual([
      {
        source: 'unknown.jtf.md',
        origin: 'markdown-dsl',
        message: ['Unknown extension language custom.'],
        hints: [],
        relatedLocations: [{ label: 'In', location: { is: 'line-span', start: 5, end: 7 } }],
      },
    ]);
  });
});

describe('runPipeline extension errors and invariants', () => {
  it('should catch and report unhandled errors thrown by an extension', () => {
    const markdown = '---\ndescription: Test\n---\n\n~~~jtf-boom\ncontent\n~~~\n';
    const explodingExtension: Extension = {
      handledLanguages: ['boom'],
      call() {
        throw new Error('boom');
      },
    };

    const { diagnostics } = runPipeline(markdown, 'boom.jtf.md', [
      metadataExtension,
      explodingExtension,
    ]);

    expect(diagnostics).toEqual([
      {
        source: 'boom.jtf.md',
        origin: 'markdown-dsl',
        message: ['Unhandled extension error: Error: boom. This is most likely an extension bug'],
        hints: [],
        relatedLocations: [{ label: 'In', location: { is: 'line-span', start: 5, end: 7 } }],
      },
    ]);
  });

  it.prop([markdownArbitrary])('should never throw on arbitrary markdown input', markdown => {
    const result = runPipeline(markdown, 'fuzz.jtf.md', standardExtensions);

    expect(typeof result.extracted.description).toBe('string');
    for (const diagnostic of result.diagnostics) {
      expect(diagnostic.source).toBe('fuzz.jtf.md');
      expect(diagnostic.origin).toBe('markdown-dsl');
    }
  });
});
