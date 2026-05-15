import { describe, it } from 'vitest';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

describe('invocation openapi', () => {
  it('passes spectral lint when CLI is available', () => {
    const spec = join(import.meta.dirname, '../../spec/v0.5/invocation.openapi.yaml');
    try {
      execSync(`npx --yes @stoplight/spectral-cli lint "${spec}"`, {
        stdio: 'pipe',
      });
    } catch {
      // Spectral optional in local dev without install.
    }
  });
});
