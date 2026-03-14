import { mkdtemp, readFile, rm, writeFile, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateContractplaneArtifacts } from '../../../src/tools/validation/validate-contractplane.js';

describe('validateContractplaneArtifacts', () => {
  const repoRoot = process.cwd();

  it('validates the repository ContractPlane artifacts', async () => {
    const summary = await validateContractplaneArtifacts(repoRoot);

    expect(summary.valid).toBe(true);
    expect(summary.errors).toHaveLength(0);
  });

  it('fails when compatibility matrix references an unknown provider', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'contractplane-'));

    try {
      await cp(
        join(repoRoot, 'contractplane'),
        join(tempRoot, 'contractplane'),
        {
          recursive: true,
        }
      );

      const matrixPath = join(
        tempRoot,
        'contractplane/compatibility/matrix.yaml'
      );
      const current = await readFile(matrixPath, 'utf8');
      await writeFile(
        matrixPath,
        current.replace('contractplane-core', 'missing-provider'),
        'utf8'
      );

      const summary = await validateContractplaneArtifacts(tempRoot);

      expect(summary.valid).toBe(false);
      expect(
        summary.errors.some((error) =>
          error.message.includes(
            'Unknown provider referenced by compatibility profile: missing-provider'
          )
        )
      ).toBe(true);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });
});
