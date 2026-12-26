const noInRecordLookup = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow `in` for dynamic record lookups in favor of `Object.hasOwn`.',
    },
    schema: [],
  },
  create(context: { report: (descriptor: { node: unknown; message: string }) => void }): {
    BinaryExpression: (node: { operator: string; left: { type: string; value?: unknown } }) => void;
  } {
    return {
      BinaryExpression(node) {
        if (node.operator !== 'in') return;
        if (node.left.type === 'PrivateIdentifier') return;
        if (node.left.type === 'Literal' && typeof node.left.value === 'string') return;
        context.report({
          node,
          message:
            'Use `Object.hasOwn(obj, key)` instead of `in` for dynamic record lookups, because `in` also matches prototype properties like `constructor`.',
        });
      },
    };
  },
};

const STRYKER_PATTERN = /stryker/i;

const noStrykerSentinel = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow Stryker sentinel strings and patterns in test code.',
    },
    schema: [],
  },
  create(context: { report: (descriptor: { node: unknown; message: string }) => void }): {
    Literal: (node: { value?: unknown; regex?: { pattern: string } }) => void;
    TemplateElement: (node: { value: { raw: string; cooked: string | null } }) => void;
  } {
    const message =
      'Do not reference Stryker sentinel strings in tests; assert on real behavior instead of mutation-runner artifacts.';
    return {
      Literal(node) {
        if (typeof node.value === 'string' && STRYKER_PATTERN.test(node.value)) {
          context.report({ node, message });
          return;
        }
        if (node.regex !== undefined && STRYKER_PATTERN.test(node.regex.pattern)) {
          context.report({ node, message });
        }
      },
      TemplateElement(node) {
        const text = node.value.cooked ?? node.value.raw;
        if (STRYKER_PATTERN.test(text)) {
          context.report({ node, message });
        }
      },
    };
  },
};

export default {
  meta: {
    name: 'justify',
  },
  rules: {
    'no-in-record-lookup': noInRecordLookup,
    'no-stryker-sentinel': noStrykerSentinel,
  },
};
