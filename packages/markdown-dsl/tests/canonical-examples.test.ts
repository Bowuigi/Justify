import { loadExampleMarkdown, loadSystemJson } from '@justify/test-utils/examples.ts';
import { describe, expect, it } from 'vitest';

import { extract } from './helpers.ts';

const canonicalExamples = ['nat', 'stlc-unit', 'base-system'] as const;

describe('runPipeline canonical examples', () => {
  it.for(canonicalExamples)(
    'should extract %s markdown into a valid system matching the golden JSON',
    name => {
      const markdown = loadExampleMarkdown(name);
      const expected = loadSystemJson(name);

      const { extracted, diagnostics } = extract(markdown, `${name}/system.jtf.md`);

      expect(diagnostics).toEqual([]);
      expect(extracted).toBeAValidSystem();
      expect(extracted).toEqual(expected);
    },
  );
});
