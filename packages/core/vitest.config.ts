import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'core',
    setupFiles: ['../../test-setup.ts'],
  },
});
