import type { Query, QueryResult, System } from '@justify/core';
import {
  loadQueryJson,
  loadQueryResultJson,
  loadSystemJson,
} from '@justify/test-utils/examples.ts';
import { describe, expect, it as baseIt } from 'vitest';

import { performQuery } from '../lib.ts';
import { expectSolutions } from './helpers.ts';

interface ExampleCase {
  query: Query;
  expected: QueryResult;
}

interface CanonicalFixtures {
  natSystem: System;
  stlcSystem: System;
  natEqual: ExampleCase;
  natMultiply: ExampleCase;
  stlcSimple: ExampleCase;
  stlcApply: ExampleCase;
  stlcMember: ExampleCase;
  stlcJudge: ExampleCase;
}

function loadCase(systemName: string, queryName: string): ExampleCase {
  return {
    query: loadQueryJson(systemName, queryName),
    expected: loadQueryResultJson(systemName, queryName),
  };
}

const it = baseIt.extend<CanonicalFixtures>({
  natSystem: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(loadSystemJson('nat'));
    },
    { scope: 'file' },
  ],
  stlcSystem: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(loadSystemJson('stlc-unit'));
    },
    { scope: 'file' },
  ],
  natEqual: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(loadCase('nat', 'equal'));
    },
    { scope: 'file' },
  ],
  natMultiply: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(loadCase('nat', 'multiply'));
    },
    { scope: 'file' },
  ],
  stlcSimple: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(loadCase('stlc-unit', 'simple'));
    },
    { scope: 'file' },
  ],
  stlcApply: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(loadCase('stlc-unit', 'apply'));
    },
    { scope: 'file' },
  ],
  stlcMember: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(loadCase('stlc-unit', 'member'));
    },
    { scope: 'file' },
  ],
  stlcJudge: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(loadCase('stlc-unit', 'judge'));
    },
    { scope: 'file' },
  ],
});

describe('canonical natural-number examples', () => {
  it('should infer natural-number equality matching the golden result', ({
    natSystem,
    natEqual,
  }) => {
    const solutions = expectSolutions(performQuery(natSystem, natEqual.query));

    expect({ solutions, count: solutions.length }).toEqual(natEqual.expected);
  });

  it('should infer natural-number multiplication matching the golden result', ({
    natSystem,
    natMultiply,
  }) => {
    const solutions = expectSolutions(performQuery(natSystem, natMultiply.query));

    expect({ solutions, count: solutions.length }).toEqual(natMultiply.expected);
  });
});

describe('canonical stlc-unit type checking', () => {
  it('should type-check a simple lambda term matching the golden result', ({
    stlcSystem,
    stlcSimple,
  }) => {
    const solutions = expectSolutions(performQuery(stlcSystem, stlcSimple.query));

    expect({ solutions, count: solutions.length }).toEqual(stlcSimple.expected);
  });

  it('should type-check an application term matching the golden result', ({
    stlcSystem,
    stlcApply,
  }) => {
    const solutions = expectSolutions(performQuery(stlcSystem, stlcApply.query));

    expect({ solutions, count: solutions.length }).toEqual(stlcApply.expected);
  });
});

describe('canonical stlc-unit context membership', () => {
  it('should find context members matching the golden result', ({ stlcSystem, stlcMember }) => {
    const solutions = expectSolutions(performQuery(stlcSystem, stlcMember.query));

    expect({ solutions, count: solutions.length }).toEqual(stlcMember.expected);
  });
});

describe('canonical stlc-unit open-ended judging', () => {
  it('should judge open-ended terms matching the golden result', ({ stlcSystem, stlcJudge }) => {
    const solutions = expectSolutions(performQuery(stlcSystem, stlcJudge.query));

    expect({ solutions, count: solutions.length }).toEqual(stlcJudge.expected);
  });

  it.for([9, 10])(
    'should prune infinite-type branches instead of aborting with max_results %i',
    (maxResults, { stlcSystem, stlcJudge }) => {
      const solutions = expectSolutions(
        performQuery(stlcSystem, { ...stlcJudge.query, max_results: maxResults }),
      );

      expect(solutions).toHaveLength(maxResults);
      expect(solutions.every(solution => solution.derivation !== undefined)).toBe(true);
    },
  );
});
