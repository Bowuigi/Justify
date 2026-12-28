import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'playground',
    environment: 'jsdom',
    pool: 'threads',
    setupFiles: ['../../test-setup.ts', './test-setup.ts'],
    exclude: ['e2e/**', 'node_modules/**'],
    mockReset: true,
    unstubEnvs: true,
    unstubGlobals: true,
    restoreMocks: true,
  },
});
