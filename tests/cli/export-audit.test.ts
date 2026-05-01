import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { exec } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

const execAsync = promisify(exec);

describe('ossa export audit parity', () => {
  let testDir: string;
  let ossaBin: string;

  beforeEach(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ossa-export-audit-test-'));
    ossaBin = path.resolve(__dirname, '../../dist/cli/index.js');
  });

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it('should detect missing export artifacts for supported runtimes', async () => {
    const agentDir = path.join(testDir, 'source-agent');
    await fs.mkdir(agentDir);
    
    // Create minimal agent without export artifacts
    await fs.writeFile(
      path.join(agentDir, 'manifest.ossa.yaml'),
      'apiVersion: ossa.bluefly.io/v0.5\nkind: Agent\nmetadata:\n  name: test-agent\n'
    );
    await fs.mkdir(path.join(agentDir, 'exports')); // Empty exports dir

    // Run export audit
    // Assume command: ossa export audit --source <path>
    const { stdout, stderr } = await execAsync(`node ${ossaBin} export audit --source ${agentDir}`).catch(e => e);

    // Assert it detects missing exports
    const output = stdout || stderr || '';
    
    // Convert to lowercase for case-insensitive match just in case
    const outStr = output.toLowerCase();
    
    expect(outStr).toContain('openai');
    expect(outStr).toContain('langgraph');
    expect(outStr).toContain('crewai');
    expect(outStr).toContain('autogen');
    expect(outStr).toContain('copilotkit');
    
    // Should fail/warn because artifacts are missing
    expect(output).toMatch(/missing|warn|fail/i);
  });
});
