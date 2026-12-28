import { fc, it } from '@fast-check/vitest';
import type { System, Term } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  con,
  invalidIdArb,
  invalidIdDiagnostic,
  makeRelation,
  makeRule,
  makeSystemWithPremises,
  makeValueSystem,
  ref,
  validIdArb,
} from './fixtures.ts';

function nestSucc(depth: number, leaf: Term): Term {
  let term = leaf;
  for (let idx = 0; idx < depth; idx++) {
    term = con('value', 'succ', [term]);
  }
  return term;
}

describe('valid-identifiers valid formats', () => {
  it('should accept identifiers with lowercase letters, digits, and underscores', () => {
    const system = makeValueSystem({
      check_1: makeRelation({
        arguments: [{ from: 'value', id: 'arg_0', tex: 'a' }],
        rules: [
          makeRule({
            rule: { id: 'rule_2', tex: 'R2' },
            variables: { v_0: 'v' },
            literals: { lit_1: 'l' },
            patterns: { arg_0: ref('v_0') },
          }),
        ],
      }),
    });

    expect(system).toBeAValidSystem();
  });

  it.prop([validIdArb])(
    'should accept any generated identifier matching lowercase alphanumeric underscore rules',
    id => {
      const system = makeValueSystem({
        check: makeRelation({ rules: [makeRule({ variables: { [id]: 'x' } })] }),
      });

      expect(system).toBeAValidSystem();
    },
  );
});

function withSuccArgOverride(
  override: Partial<System['syntax'][string]['grammar'][number]['arguments'][number]>,
): System {
  const base = makeValueSystem();
  const baseValue = base.syntax.value!;
  const succGrammar = baseValue.grammar[1]!;
  return {
    ...base,
    syntax: {
      value: {
        ...baseValue,
        grammar: [
          baseValue.grammar[0]!,
          { ...succGrammar, arguments: [{ ...succGrammar.arguments[0]!, ...override }] },
        ],
      },
    },
  };
}

describe('valid-identifiers syntax definitions', () => {
  it.prop([invalidIdArb])(
    'should report VI-I for invalid syntax category, constructor, and grammar argument ids',
    badId => {
      const base = makeValueSystem();
      const baseValue = base.syntax.value!;
      const badCat: System = { ...base, syntax: { [badId]: baseValue } };
      const badCon: System = {
        ...base,
        syntax: {
          value: {
            ...baseValue,
            grammar: [{ ...baseValue.grammar[0]!, id: badId }, baseValue.grammar[1]!],
          },
        },
      };
      const badFrom = withSuccArgOverride({ from: badId });
      const badArg = withSuccArgOverride({ id: badId });
      const argPath = ['system', 'syntax', 'value', 'grammar', 'succ', 'arguments'];

      expect
        .soft(badCat)
        .toBeASystemReturningValidationErrors(
          invalidIdDiagnostic(badId, ['system', 'syntax', badId]),
        );
      expect
        .soft(badCon)
        .toBeASystemReturningValidationErrors(
          invalidIdDiagnostic(badId, ['system', 'syntax', 'value', 'grammar', badId]),
        );
      expect
        .soft(badFrom)
        .toBeASystemReturningValidationErrors(invalidIdDiagnostic(badId, [...argPath, 'pred']));
      expect
        .soft(badArg)
        .toBeASystemReturningValidationErrors(invalidIdDiagnostic(badId, [...argPath, badId]));
    },
  );
});

describe('valid-identifiers relation and rule definitions', () => {
  it.prop([invalidIdArb])(
    'should report VI-I for invalid relation, rule, argument, literal, and variable ids',
    badId => {
      const badRel = makeValueSystem({ [badId]: makeRelation() });
      const badFrom = makeValueSystem({
        check: makeRelation({ arguments: [{ from: badId, id: 'item', tex: 'v' }] }),
      });
      const badArg = makeValueSystem({
        check: makeRelation({ arguments: [{ from: 'value', id: badId, tex: 'v' }] }),
      });
      const badRule = makeValueSystem({
        check: makeRelation({ rules: [makeRule({ rule: { id: badId, tex: 'Bad' } })] }),
      });
      const badLit = makeValueSystem({
        check: makeRelation({ rules: [makeRule({ literals: { [badId]: 'l' } })] }),
      });
      const badVar = makeValueSystem({
        check: makeRelation({ rules: [makeRule({ variables: { [badId]: 'v' } })] }),
      });
      const baseRule = ['system', 'relations', 'check', 'rules', 'base'];

      expect(badRel).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, ['system', 'relations', badId]),
      );
      expect(badRel).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, ['system', 'relations', badId, 'rules', 'base', 'patterns']),
      );
      expect(badFrom).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, ['system', 'relations', 'check', 'arguments', 'item']),
      );
      expect(badArg).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, ['system', 'relations', 'check', 'arguments', badId]),
      );
      expect(badRule).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, ['system', 'relations', 'check', 'rules', badId]),
      );
      expect(badLit).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, [...baseRule, 'literals']),
      );
      expect(badVar).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, [...baseRule, 'variables']),
      );
    },
  );
});

describe('valid-identifiers patterns and terms', () => {
  it.prop([invalidIdArb, fc.integer({ min: 0, max: 6 })])(
    'should report VI-I for invalid pattern keys, constructors, and arbitrarily nested refs',
    (badId, depth) => {
      const patPath = ['system', 'relations', 'check', 'rules', 'base', 'patterns'];
      const termPath = [...patPath, 'item'];
      const makePattern = (item: Term): System =>
        makeValueSystem({ check: makeRelation({ rules: [makeRule({ patterns: { item } })] }) });
      const badKey = makeValueSystem({
        check: makeRelation({ rules: [makeRule({ patterns: { [badId]: ref('item') } })] }),
      });

      expect(badKey).toBeASystemReturningValidationErrors(invalidIdDiagnostic(badId, patPath));
      expect(makePattern(con(badId, 'zero'))).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, termPath),
      );
      expect(makePattern(con('value', badId))).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, termPath),
      );
      expect(makePattern(nestSucc(depth, ref(badId)))).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, termPath),
      );
    },
  );
});

describe('valid-identifiers premises and primitive tags', () => {
  it.prop([invalidIdArb])(
    'should report VI-I for invalid premise relation, premise arg, and primitive tag fields',
    badId => {
      const premPath = ['system', 'relations', 'check', 'rules', 'base', 'premises', 0];
      const argPath = [...premPath, 'arguments', 0];
      const makeTag = (tag: Term): System =>
        makeSystemWithPremises([{ relation: 'prim_not_con', args: [tag, ref('item')] }]);

      expect(
        makeSystemWithPremises([{ relation: badId, args: [] }]),
      ).toBeASystemReturningValidationErrors(invalidIdDiagnostic(badId, premPath));
      expect(
        makeSystemWithPremises([{ relation: 'check', args: [ref(badId)] }]),
      ).toBeASystemReturningValidationErrors(invalidIdDiagnostic(badId, argPath));
      expect(makeTag(ref(badId))).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, argPath),
      );
      expect(makeTag(con(badId, 'zero'))).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, argPath),
      );
      expect(makeTag(con('value', badId))).toBeASystemReturningValidationErrors(
        invalidIdDiagnostic(badId, argPath),
      );
    },
  );
});
