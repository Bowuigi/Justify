import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'markdown-dsl',
    setupFiles: ['../../test-setup.ts', '../validator/test-setup.ts', './test-setup.ts'],
    mockReset: true,
    unstubEnvs: true,
    unstubGlobals: true,
    restoreMocks: true,
  },
});
