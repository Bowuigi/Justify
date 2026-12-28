import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'validator',
    setupFiles: ['../../test-setup.ts', './test-setup.ts'],
    mockReset: true,
    unstubEnvs: true,
    unstubGlobals: true,
    restoreMocks: true,
  },
});
