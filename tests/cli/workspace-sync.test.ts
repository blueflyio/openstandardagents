import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { exec } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

const execAsync = promisify(exec);

describe('ossa workspace projection', () => {
  let testDir: string;
  let ossaBin: string;

  beforeEach(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ossa-workspace-test-'));
    ossaBin = path.resolve(__dirname, '../../dist/cli/index.js');
  });

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it('should treat .agents/ as a generated projection and .agents-workspace/ as ignored runtime overlay', async () => {
    // 1. Create a mock source agent
    const agentDir = path.join(testDir, 'source-agent');
    await fs.mkdir(agentDir);
    await fs.writeFile(
      path.join(agentDir, 'manifest.ossa.yaml'),
      'apiVersion: ossa.bluefly.io/v0.5\nkind: Agent\nmetadata:\n  name: test-agent\n'
    );

    // 2. Run workspace sync
    await execAsync(`node ${ossaBin} workspace sync --source ${agentDir} --cwd ${testDir}`);

    // Assert .agents/ is generated
    const agentsDirExists = await fs.access(path.join(testDir, '.agents')).then(() => true).catch(() => false);
    expect(agentsDirExists).toBe(true);

    // Assert .agents/ contains the projected agent
    const projectedAgentExists = await fs.access(path.join(testDir, '.agents', 'test-agent', 'manifest.ossa.yaml')).then(() => true).catch(() => false);
    expect(projectedAgentExists).toBe(true);

    // 3. Run workspace init / runtime command
    await execAsync(`node ${ossaBin} workspace init --cwd ${testDir}`);

    // Assert .agents-workspace/ is created
    const workspaceDirExists = await fs.access(path.join(testDir, '.agents-workspace')).then(() => true).catch(() => false);
    expect(workspaceDirExists).toBe(true);

    // Assert .gitignore has .agents-workspace
    const gitignoreContent = await fs.readFile(path.join(testDir, '.gitignore'), 'utf8').catch(() => '');
    expect(gitignoreContent).toContain('.agents-workspace');
  });
});
