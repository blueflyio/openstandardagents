import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { exec } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

const execAsync = promisify(exec);

describe('ossa policy references', () => {
  let testDir: string;
  let ossaBin: string;

  beforeEach(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ossa-policy-test-'));
    ossaBin = path.resolve(__dirname, '../../dist/cli/index.js');
  });

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it('should scaffold policy references instead of canonical Cedar bodies', async () => {
    const agentDir = path.join(testDir, 'test-agent');
    
    // Assume `wizard` command scaffolds the structure
    await execAsync(`node ${ossaBin} wizard --non-interactive --name test-agent --out ${agentDir}`);

    // Assert policies/policy.refs.yaml exists
    const refsExist = await fs.access(path.join(agentDir, 'policies', 'policy.refs.yaml')).then(() => true).catch(() => false);
    expect(refsExist).toBe(true);

    // Assert canonical Cedar bodies are not scaffolded in policies/ by default
    const filesInPolicies = await fs.readdir(path.join(agentDir, 'policies'));
    const cedarFiles = filesInPolicies.filter(f => f.endsWith('.cedar'));
    expect(cedarFiles.length).toBe(0);

    // Optionally check if examples exist
    const examplesDir = path.join(agentDir, 'policies', 'examples');
    const examplesExist = await fs.access(examplesDir).then(() => true).catch(() => false);
    if (examplesExist) {
      const exampleFiles = await fs.readdir(examplesDir);
      // Example folder may contain .cedar files
      expect(exampleFiles.every(f => f.endsWith('.cedar') || f.endsWith('.md'))).toBe(true);
    }
  });
});
