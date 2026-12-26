import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'inferencer',
    setupFiles: ['../../test-setup.ts'],
  },
});
