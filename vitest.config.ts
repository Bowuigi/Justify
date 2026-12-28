import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      exclude: [
        '**/codegen/**',
        '**/tests/**',
        '**/e2e/**',
        '**/test-setup.ts',
        '**/*.config.ts',
        'packages/test-utils/**',
      ],
    },
    projects: [
      'packages/core',
      'packages/validator',
      'packages/inferencer',
      'packages/tex-extractor',
      'packages/markdown-dsl',
      'packages/cli',
      'packages/playground',
    ],
  },
});
