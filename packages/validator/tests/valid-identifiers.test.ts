import { fc, it } from '@fast-check/vitest';
import type { System, Term } from '@justify/core';
import { describe, expect } from 'vitest';

import {
  con,
  invalidIdDiagnostic,
  makeRelation,
  makeRule,
  makeSystemWithPremises,
  makeValueSystem,
  ref,
} from './fixtures.ts';

function nestSucc(depth: number, leaf: Term): Term {
  let term = leaf;
  for (let idx = 0; idx < depth; idx++) {
    term = con('value', 'succ', [term]);
  }
  return term;
}

describe('valid-identifiers formats', () => {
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

  it('should reject an identifier with a valid prefix followed by invalid characters', () => {
    const system = makeValueSystem({ 'abc-def': makeRelation() });

    expect(system).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('abc-def', ['system', 'relations', 'abc-def']),
    );
  });
});

describe('valid-identifiers syntax definitions', () => {
  it('should report VI-I for an invalid syntax category identifier', () => {
    const system = makeValueSystem();
    system.syntax.BadCat = system.syntax.value!;
    delete system.syntax.value;

    expect(system).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadCat', ['system', 'syntax', 'BadCat']),
    );
  });

  it('should report VI-I for an invalid grammar constructor identifier', () => {
    const system = makeValueSystem();
    system.syntax.value!.grammar[0]!.id = 'BadCon';

    expect(system).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadCon', ['system', 'syntax', 'value', 'grammar', 'BadCon']),
    );
  });

  it('should report VI-I for invalid grammar argument category and id', () => {
    const badFrom = makeValueSystem();
    badFrom.syntax.value!.grammar[1]!.arguments[0]!.from = 'BadFrom';
    const badId = makeValueSystem();
    badId.syntax.value!.grammar[1]!.arguments[0]!.id = 'BadArg';
    const basePath = ['system', 'syntax', 'value', 'grammar', 'succ', 'arguments'];

    expect(badFrom).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadFrom', [...basePath, 'pred']),
    );
    expect(badId).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadArg', [...basePath, 'BadArg']),
    );
  });
});

describe('valid-identifiers relation and rule definitions', () => {
  it('should report VI-I for invalid relation argument category and id', () => {
    const badFrom = makeValueSystem({
      check: makeRelation({ arguments: [{ from: 'BadFrom', id: 'item', tex: 'v' }] }),
    });
    const badId = makeValueSystem({
      check: makeRelation({ arguments: [{ from: 'value', id: 'BadArg', tex: 'v' }] }),
    });

    expect(badFrom).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadFrom', ['system', 'relations', 'check', 'arguments', 'item']),
    );
    expect(badId).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadArg', ['system', 'relations', 'check', 'arguments', 'BadArg']),
    );
  });

  it('should report VI-I for an invalid rule identifier', () => {
    const system = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ rule: { id: 'BadRule', tex: 'Bad' } })] }),
    });

    expect(system).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadRule', ['system', 'relations', 'check', 'rules', 'BadRule']),
    );
  });

  it('should report VI-I for invalid rule literal and variable map keys', () => {
    const badLit = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ literals: { BadLit: 'l' } })] }),
    });
    const badVar = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ variables: { BadVar: 'v' } })] }),
    });

    expect(badLit).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadLit', ['system', 'relations', 'check', 'rules', 'base', 'literals']),
    );
    expect(badVar).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadVar', ['system', 'relations', 'check', 'rules', 'base', 'variables']),
    );
  });
});

describe('valid-identifiers patterns and terms', () => {
  it('should report VI-I for invalid relation id and pattern keys in patterns', () => {
    const badRel = makeValueSystem({ BadRel: makeRelation() });
    const badKey = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ patterns: { BadPat: ref('item') } })] }),
    });

    expect(badRel).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadRel', ['system', 'relations', 'BadRel', 'rules', 'base', 'patterns']),
    );
    expect(badKey).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadPat', ['system', 'relations', 'check', 'rules', 'base', 'patterns']),
    );
  });

  it('should report VI-I for invalid ref, constructor, and nested terms in patterns', () => {
    const patternPath = ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'];
    const makePattern = (item: Term): System =>
      makeValueSystem({ check: makeRelation({ rules: [makeRule({ patterns: { item } })] }) });

    expect(makePattern(ref('BadRef'))).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadRef', patternPath),
    );
    expect(makePattern(con('BadFrom', 'zero'))).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadFrom', patternPath),
    );
    expect(makePattern(con('value', 'BadTag'))).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadTag', patternPath),
    );
    expect(
      makePattern(con('value', 'succ', [ref('BadNested')])),
    ).toBeASystemReturningValidationErrors(invalidIdDiagnostic('BadNested', patternPath));
  });
});

describe('valid-identifiers premises and primitive tags', () => {
  it('should report VI-I for invalid premise relation and non-primitive premise argument', () => {
    const badRel = makeSystemWithPremises([{ relation: 'BadRel', args: [] }]);
    const badArg = makeSystemWithPremises([{ relation: 'check', args: [ref('BadArg')] }]);
    const premPath = ['system', 'relations', 'check', 'rules', 'base', 'premises', 0];

    expect(badRel).toBeASystemReturningValidationErrors(invalidIdDiagnostic('BadRel', premPath));
    expect(badArg).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadArg', [...premPath, 'arguments', 0]),
    );
  });

  it('should report VI-I for invalid ref and constructor fields on primitive tag arguments', () => {
    const tagPath = [
      'system',
      'relations',
      'check',
      'rules',
      'base',
      'premises',
      0,
      'arguments',
      0,
    ];
    const makeTag = (tag: Term): System =>
      makeSystemWithPremises([{ relation: 'prim_not_con', args: [tag, ref('item')] }]);

    expect(makeTag(ref('BadRef'))).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadRef', tagPath),
    );
    expect(makeTag(con('BadFrom', 'zero'))).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadFrom', tagPath),
    );
    expect(makeTag(con('value', 'BadTag'))).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic('BadTag', tagPath),
    );
  });
});

describe('valid-identifiers properties', () => {
  it.prop([fc.stringMatching(/^[a-z][a-z0-9_]{0,12}$/)])(
    'should accept any generated identifier matching lowercase alphanumeric underscore rules',
    id => {
      const system = makeValueSystem({
        check: makeRelation({ rules: [makeRule({ variables: { [id]: 'x' } })] }),
      });

      expect(system).toBeAValidSystem();
    },
  );

  it.prop([
    fc.oneof(
      fc.constant(''),
      fc.stringMatching(/^[A-Z][a-z0-9_]{0,6}$/),
      fc.stringMatching(/^[0-9][a-z0-9_]{0,6}$/),
      fc.stringMatching(/^_[a-z0-9_]{0,6}$/),
      fc.stringMatching(/^[a-z][a-z0-9_]{0,5}[-! A-Z][a-z0-9_]{0,3}$/),
    ),
  ])('should reject any generated identifier outside lowercase alphanumeric rules', badId => {
    const system = makeValueSystem({
      check: makeRelation({ rules: [makeRule({ variables: { [badId]: 'x' } })] }),
    });

    expect(system).toBeASystemReturningValidationErrors(
      invalidIdDiagnostic(badId, ['system', 'relations', 'check', 'rules', 'base', 'variables']),
    );
  });

  it.prop([fc.integer({ min: 1, max: 6 })])(
    'should report VI-I for an invalid ref buried under arbitrarily nested constructors',
    depth => {
      const system = makeValueSystem({
        check: makeRelation({
          rules: [makeRule({ patterns: { item: nestSucc(depth, ref('BadLeaf')) } })],
        }),
      });
      const path = ['system', 'relations', 'check', 'rules', 'base', 'patterns', 'item'];

      expect(system).toBeASystemReturningValidationErrors(invalidIdDiagnostic('BadLeaf', path));
    },
  );
});
