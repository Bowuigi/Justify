import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import { performQuery } from '../lib.ts';
import {
  coreCon,
  derivationOf,
  expectSolutions,
  makeRelation,
  pair,
  query,
  ref,
  rule,
  successorValue,
  valueSystem,
  zeroValue,
} from './helpers.ts';

const fixtureSystem = valueSystem('A minimal system for public query tests', {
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
      rule('pair', { left: 'l', right: 'r' }, { item: pair(ref('left'), ref('right')) }, [
        { relation: 'value', args: [ref('left')] },
        { relation: 'value', args: [ref('right')] },
      ]),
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
});

const pairQuery = query('pair', [ref('item')], ['item']);

describe('performQuery result boundary', () => {
  it('should bind query variables to constructor terms', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, pairQuery));

    expect(solutions).toHaveLength(1);
    expect(solutions[0]?.variables).toEqual({ item: pair(zeroValue, zeroValue) });
  });

  it('should return a literal binding when matched', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('label', [ref('name')], ['name'])),
    );

    expect(solutions).toHaveLength(1);
    expect(solutions[0]?.variables).toEqual({ name: { is: 'lit', id: 'yes' } });
    expect(derivationOf(solutions[0]!).rule).toBe('yes');
  });

  it('should not expose internal rule variables', () => {
    const solutions = expectSolutions(performQuery(fixtureSystem, pairQuery));

    expect(Object.keys(solutions[0]!.variables)).toEqual(['item']);
  });

  it('should keep the query variable binding when an internal rule variable shares its name', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('shadowed', [ref('item')], ['item'])),
    );

    expect(solutions).toHaveLength(1);
    expect(solutions[0]?.variables).toEqual({ item: successorValue });
  });

  it('should match a positive literal query', () => {
    const solutions = expectSolutions(
      performQuery(fixtureSystem, query('label', [ref('yes')], [], { literals: { yes: 'yes' } })),
    );

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!.variables).toEqual({});
    expect(derivationOf(solutions[0]!).rule).toBe('yes');
  });

  it('should return no solutions when no rule matches', () => {
    const solutions = expectSolutions(
      performQuery(
        fixtureSystem,
        query('label', [ref('unknown')], [], { literals: { unknown: 'unknown' } }),
      ),
    );

    expect(solutions).toEqual([]);
  });
});

describe('performQuery rule compilation', () => {
  it('should support multiple rules and recursive derivations', () => {
    const zeroSolutions = expectSolutions(performQuery(fixtureSystem, query('value', [zeroValue])));
    const successorSolutions = expectSolutions(
      performQuery(fixtureSystem, query('value', [successorValue])),
    );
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
      const valueQuery = {
        ...query('value', [ref('value')], ['value']),
        max_results: maxResults,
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
    const result = performQuery(fixtureSystem, query('value', [ref('missing')]));

    expect(result).toFailWithFatalError('(UnboundIdentifierError)');
    expect(result).toFailWithFatalError("Unbound identifier 'missing'");
    expect(result).toFailWithFatalError('not a bound variable or literal');
  });
});
