import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'markdown-dsl',
    setupFiles: ['../../test-setup.ts'],
  },
});
