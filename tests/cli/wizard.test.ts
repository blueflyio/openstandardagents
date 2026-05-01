import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { exec } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

const execAsync = promisify(exec);

describe('ossa wizard scaffold', () => {
  let testDir: string;
  let ossaBin: string;

  beforeEach(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ossa-wizard-test-'));
    ossaBin = path.resolve(__dirname, '../../dist/cli/index.js');
  });

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it('should generate the complete canonical OSSA folder structure', async () => {
    const agentDir = path.join(testDir, 'test-agent');
    
    // Assume `wizard` command supports --non-interactive, --name, and --out flags
    await execAsync(`node ${ossaBin} wizard --non-interactive --name test-agent --out ${agentDir}`);

    // Assert files exist
    const expectedPaths = [
      'manifest.ossa.yaml',
      'README.md',
      'schemas/inputs.schema.json',
      'schemas/outputs.schema.json',
      'schemas/config.schema.json',
      'prompts/system.md',
      'prompts/developer.md',
      'tools/',
      'policies/policy.refs.yaml',
      'policies/approval-gates.yaml',
      'memory/memory.schema.json',
      'evals/',
      'tests/',
      'exports/'
    ];

    for (const p of expectedPaths) {
      const fullPath = path.join(agentDir, p);
      const exists = await fs.access(fullPath).then(() => true).catch(() => false);
      expect(exists).toBe(true);
    }
  });
});
