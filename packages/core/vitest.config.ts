import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'core',
    setupFiles: ['../../test-setup.ts'],
    mockReset: true,
    unstubEnvs: true,
    unstubGlobals: true,
    restoreMocks: true,
  },
});
