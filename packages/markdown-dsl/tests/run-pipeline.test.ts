import { fc, it } from '@fast-check/vitest';
import type { Diagnostic } from '@justify/core';
import { describe, expect } from 'vitest';

import { metadataExtension } from '../extensions.ts';
import { runPipeline, type Extension } from '../mod.ts';
import { extract } from './helpers.ts';

const NORMALIZATION_SAMPLE = String.raw`---
description: Casing, tilde, and whitespace normalization
---

#   Syntax

##  Number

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

function captureScopes(markdown: string): {
  diagnostics: Array<Diagnostic>;
  scopes: Array<Array<string>>;
} {
  const scopes: Array<Array<string>> = [];
  const spyExtension: Extension = {
    handledLanguages: ['spy'],
    call(input) {
      scopes.push(input.scope);
      return [];
    },
  };
  const { diagnostics } = runPipeline(markdown, 'heading.jtf.md', [
    metadataExtension,
    spyExtension,
  ]);
  return { diagnostics, scopes };
}

describe('runPipeline normalization and CRLF', () => {
  it('should normalize heading case, extra spaces, and tilde fences into a valid system', () => {
    const { extracted, diagnostics } = extract(NORMALIZATION_SAMPLE, 'norm.jtf.md');

    expect(diagnostics).toEqual([]);
    expect(extracted.description).toBe('Casing, tilde, and whitespace normalization');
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
    expect(extracted).toBeAValidSystem();
  });

  it('should report a rule parse error on CRLF line endings inside jtf-rule', () => {
    // Suspected production bug: rule.peggyjs only accepts "\n" and rejects "\r\n".
    const crlf = NORMALIZATION_SAMPLE.replaceAll('\n', '\r\n');

    const { extracted, diagnostics } = extract(crlf, 'crlf.jtf.md');

    expect(extracted.syntax.number?.grammar).toHaveLength(2);
    expect(diagnostics).toMatchDiagnostics([
      {
        source: 'crlf.jtf.md',
        origin: 'markdown-dsl',
        message: [expect.stringContaining(String.raw`but "\r" found`)],
      },
    ]);
  });
});

describe('runPipeline heading scope', () => {
  it('should report an empty scope for blocks before any heading', () => {
    const markdown = '---\ndescription: Test\n---\n\n~~~jtf-spy\nx\n~~~\n';

    const { diagnostics, scopes } = captureScopes(markdown);

    expect(diagnostics).toEqual([]);
    expect(scopes).toEqual([[]]);
  });

  it('should start with an empty scope when a depth-2 heading appears before depth-1', () => {
    const markdown = '---\ndescription: Test\n---\n\n## Only\n\n~~~jtf-spy\nx\n~~~\n';

    const { diagnostics, scopes } = captureScopes(markdown);

    expect(diagnostics).toEqual([]);
    expect(scopes).toEqual([['only']]);
  });

  it('should capture separate normalized scopes across multiple blocks in sequence', () => {
    const markdown =
      '---\ndescription: Test\n---\n\n~~~jtf-spy\na\n~~~\n\n# SyNtAx\n\n## NuMbEr\n\n~~~jtf-spy\nb\n~~~\n\n# &#32;Relations&#32;\n\n## &#32;MyRel&#32;\n\n~~~jtf-spy\nc\n~~~\n';

    const { diagnostics, scopes } = captureScopes(markdown);

    expect(diagnostics).toEqual([]);
    expect(scopes).toEqual([[], ['syntax', 'number'], ['relations', 'myrel']]);
  });
});

describe('runPipeline diagnostics', () => {
  it('should report missing metadata when a document has no YAML frontmatter', () => {
    const markdown = '# Syntax\n\nSome text without frontmatter.\n';

    const { extracted, diagnostics } = extract(markdown, 'empty.jtf.md');

    expect(extracted.description).toBe('');
    expect(diagnostics).toMatchDiagnostics([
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

    const { diagnostics } = extract(markdown, 'bad-meta.jtf.md');

    expect(diagnostics).toMatchDiagnostics([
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

  it('should report an unknown extension language with the code block line span', () => {
    const markdown = '---\ndescription: Test\n---\n\n~~~jtf-custom\nhello\n~~~\n';

    const { diagnostics } = extract(markdown, 'unknown.jtf.md');

    expect(diagnostics).toMatchDiagnostics([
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

describe('runPipeline extension composition and errors', () => {
  it('should compose extensions sequentially so earlier outputs feed later extensions', () => {
    const markdown = '---\ndescription: Initial\n---\n\n~~~jtf-alias\nUpdated\n~~~\n';
    const aliasExtension: Extension = {
      handledLanguages: ['alias'],
      call(input) {
        return [
          {
            type: 'block',
            scope: [],
            language: 'metadata',
            contents: `description: ${input.contents.trim()}`,
          },
        ];
      },
    };

    const { extracted, diagnostics } = runPipeline(markdown, 'compose.jtf.md', [
      aliasExtension,
      metadataExtension,
    ]);

    expect(diagnostics).toEqual([]);
    expect(extracted.description).toBe('Updated');
  });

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

    expect(diagnostics).toMatchDiagnostics([
      {
        source: 'boom.jtf.md',
        origin: 'markdown-dsl',
        message: ['Unhandled extension error: Error: boom. This is most likely an extension bug'],
        hints: [],
        relatedLocations: [{ label: 'In', location: { is: 'line-span', start: 5, end: 7 } }],
      },
    ]);
  });
});

describe('runPipeline fuzz invariants', () => {
  it.prop([markdownArbitrary])('should produce well-formed output on arbitrary markdown', md => {
    const result = extract(md, 'fuzz.jtf.md');

    expect(result.extracted.description).toBeTypeOf('string');
    expect(result.extracted.syntax).toBeTypeOf('object');
    expect(result.extracted.relations).toBeTypeOf('object');
    for (const diagnostic of result.diagnostics) {
      expect(diagnostic.source).toBe('fuzz.jtf.md');
      expect(diagnostic.origin).toBe('markdown-dsl');
      expect(diagnostic.message.length).toBeGreaterThan(0);
      expect(Array.isArray(diagnostic.hints)).toBe(true);
      const lastLoc = diagnostic.relatedLocations.at(-1)?.location;
      expect.assert(lastLoc?.is === 'line-span', 'Expected trailing line-span location');
      expect(lastLoc.start).toBeGreaterThanOrEqual(1);
      expect(lastLoc.end).toBeGreaterThanOrEqual(lastLoc.start);
    }
  });
});
