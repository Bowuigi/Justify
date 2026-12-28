import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'cli',
    testTimeout: 30_000,
    setupFiles: ['../../test-setup.ts', './test-setup.ts'],
    mockReset: true,
    unstubEnvs: true,
    unstubGlobals: true,
    restoreMocks: true,
  },
});
