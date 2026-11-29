import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Let tests import CLI sources without a prior `pnpm build` (CI runs test:unit before build).
    alias: {
      '@bluefly/ossa-validator': fileURLToPath(
        new URL('./packages/validator/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    include: [
      'tests/conformance/**/*.spec.ts',
      'tests/cli/perfect-agent-export.spec.ts',
      'packages/*/tests/**/*.spec.ts',
    ],
    testTimeout: 30_000,
  },
});
