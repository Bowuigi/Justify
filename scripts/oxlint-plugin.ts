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

export default {
  meta: {
    name: 'justify',
  },
  rules: {
    'no-in-record-lookup': noInRecordLookup,
  },
};
