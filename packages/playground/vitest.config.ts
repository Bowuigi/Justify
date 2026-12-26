import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'playground',
    environment: 'jsdom',
    pool: 'vmThreads',
    setupFiles: ['../../test-setup.ts', './test-setup.ts'],
    exclude: ['e2e/**', 'node_modules/**'],
  },
});
