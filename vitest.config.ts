import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/conformance/**/*.spec.ts', 'packages/*/tests/**/*.spec.ts'],
    testTimeout: 30_000,
  },
});
