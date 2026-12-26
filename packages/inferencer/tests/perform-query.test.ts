import { fc, it } from '@fast-check/vitest';
import type { Query, System } from '@justify/core';
import { describe, expect } from 'vitest';

import { performQuery } from '../lib.ts';
import { coreCon, derivationOf, expectSolutions, makeRelation, ref, rule } from './helpers.ts';

const zeroValue = coreCon('value', 'zero', []);
const successorValue = coreCon('value', 'succ', [zeroValue]);

const fixtureSystem: System = {
  description: 'A minimal system for public query tests',
  syntax: {
    value: {
      description: 'Values',
      suggestions: ['v'],
      grammar: [
        {
          id: 'zero',
          description: 'The zero value',
          tex_parts: ['0'],
          fixity: 'none',
          arguments: [],
        },
        {
          id: 'succ',
          description: 'The successor of a value',
          tex_parts: ['S'],
          fixity: 'prefix',
          arguments: [{ from: 'value', id: 'value', tex: 'v' }],
        },
        {
          id: 'pair',
          description: 'A pair of values',
          tex_parts: ['(', ',', ')'],
          fixity: 'infix',
          arguments: [
            { from: 'value', id: 'left', tex: 'l' },
            { from: 'value', id: 'right', tex: 'r' },
          ],
        },
      ],
    },
  },
  relations: {
    value: makeRelation(
      'A value is a zero or a successor',
      ['item'],
      [
        rule('zero', {}, { item: zeroValue }, []),
        rule('succ', { value: 'v' }, { item: coreCon('value', 'succ', [ref('value')]) }, [
          { relation: 'value', args: [ref('value')] },
        ]),
      ],
    ),
    pair: makeRelation(
      'A pair of values',
      ['item'],
      [
        rule(
          'pair',
          { left: 'l', right: 'r' },
          { item: coreCon('value', 'pair', [ref('left'), ref('right')]) },
          [
            { relation: 'value', args: [ref('left')] },
            { relation: 'value', args: [ref('right')] },
          ],
        ),
      ],
    ),
    shadowed: makeRelation(
      'A successor whose internal variable shares the query variable name',
      ['arg'],
      [
        rule('shadow', { item: 'v' }, { arg: coreCon('value', 'succ', [ref('item')]) }, [
          { relation: 'value', args: [ref('item')] },
        ]),
      ],
    ),
    label: {
      description: 'A supported label',
      tex_parts: [],
      fixity: 'none',
      arguments: [{ from: 'literal', id: 'name', tex: 'l' }],
      rules: [
        {
          rule: { id: 'yes', tex: 'Yes' },
          variables: {},
          literals: { yes: 'yes' },
          patterns: { name: ref('yes') },
          premises: [],
        },
        {
          rule: { id: 'no', tex: 'No' },
          variables: {},
          literals: { no: 'no' },
          patterns: { name: ref('no') },
          premises: [],
        },
      ],
    },
  },
};

const pairQuery: Query = {
  relation: 'pair',
  max_results: 1,
  variables: { item: 'v' },
  literals: {},
  args: [ref('item')],
};

const zeroQuery: Query = {
  relation: 'value',
  max_results: 1,
  variables: {},
  literals: {},
  args: [zeroValue],
};

const successorQuery: Query = {
  relation: 'value',
  max_results: 1,
  variables: {},
  literals: {},
  args: [successorValue],
};

const literalQuery: Query = {
  relation: 'label',
  max_results: 1,
  variables: { name: 'l' },
  literals: {},
  args: [ref('name')],
};

const unsupportedLiteralQuery: Query = {
  relation: 'label',
  max_results: 1,
  variables: {},
  literals: { unknown: 'unknown' },
  args: [ref('unknown')],
};

const shadowedQuery: Query = {
  relation: 'shadowed',
  max_results: 1,
  variables: { item: 'v' },
  literals: {},
  args: [ref('item')],
};

const unboundReferenceQuery: Query = {
  relation: 'value',
  max_results: 1,
  variables: {},
  literals: {},
  args: [ref('missing')],
};

describe('performQuery result boundary', () => {
  it('should bind query variables to constructor terms', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, pairQuery));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]?.variables).toEqual({
      item: {
        is: 'con',
        from: 'value',
        tag: 'pair',
        args: [
          { is: 'con', from: 'value', tag: 'zero', args: [] },
          { is: 'con', from: 'value', tag: 'zero', args: [] },
        ],
      },
    });
  });

  it('should return a literal binding when matched', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, literalQuery));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]?.variables).toEqual({ name: { is: 'lit', id: 'yes' } });
    expect(derivationOf(solutions[0]!).rule).toBe('yes');
  });

  it('should not expose internal rule variables', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, pairQuery));

    expect(Object.keys(solutions[0]!.variables)).toEqual(['item']);
  });

  it('should keep the query variable binding when an internal rule variable shares its name', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, shadowedQuery));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]?.variables).toEqual({ item: successorValue });
  });

  it('should return no solutions when no rule matches', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, unsupportedLiteralQuery));

    expect(solutions).toEqual([]);
  });
});

describe('performQuery rule compilation', () => {
  it('should support multiple rules and recursive derivations', () => {
    const zeroSolutions = expectSolutions(performQuery(fixtureSystem, zeroQuery));
    const successorSolutions = expectSolutions(performQuery(fixtureSystem, successorQuery));
    const derivation = derivationOf(successorSolutions[0]!);

    expect(zeroSolutions[0]?.derivation?.rule).toBe('zero');
    expect(derivation.rule).toBe('succ');
    expect(derivation.premises[0]?.relation).toBe('value');
    expect(derivation.premises[0]?.rule).toBe('zero');
  });

  it('should record multiple premises in order', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, pairQuery));
    const derivation = derivationOf(solutions[0]!);

    expect(derivation.rule).toBe('pair');
    expect(derivation.premises.map(premise => premise.relation)).toEqual(['value', 'value']);
  });

  it.prop([fc.integer({ min: 0, max: 6 })])(
    'should return exactly max_results solutions with only query variables exposed',
    maxResults => {
      const valueQuery: Query = {
        relation: 'value',
        max_results: maxResults,
        variables: { value: 'v' },
        literals: {},
        args: [ref('value')],
      };

      const solutions = expectSolutions(performQuery(fixtureSystem, valueQuery));

      expect(solutions).toHaveLength(maxResults);
      for (const solution of solutions) {
        expect(Object.keys(solution.variables)).toEqual(['value']);
        expect(solution.derivation).toBeDefined();
      }
    },
  );
});

describe('performQuery fatal errors', () => {
  it('should report an unbound query reference as a fatal error string', () => {
    const result = performQuery(fixtureSystem, unboundReferenceQuery);

    expect(typeof result).toBe('string');
    if (typeof result !== 'string') {
      throw new TypeError('Expected a fatal error string.');
    }
    expect(result).toContain('(UnboundIdentifierError)');
    expect(result).toContain("Unbound identifier 'missing'");
    expect(result).toContain('not a bound variable or literal');
  });
});
