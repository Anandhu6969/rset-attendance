import { defineConfig } from 'vitest/config';

// Unit tests only cover the pure modules in src/lib, so no Vite plugins are needed here.
// (Run through `npm test`, which uses scripts/vitest.mjs to avoid a Windows drive-letter issue.)
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
