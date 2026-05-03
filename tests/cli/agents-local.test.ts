import { AgentsLocalCommand } from '../../src/cli/commands/agents-local.command';

describe('agents-local command', () => {
  it('parses sync flags correctly', () => {
    // Assuming command builder or args parsing check here
    const cmd = new AgentsLocalCommand();
    
    // Testing dry-run flag
    expect(cmd.parseArgs(['sync', '--dry-run'])).toMatchObject({ dryRun: true });
    
    // Testing additive and backup flags
    expect(cmd.parseArgs(['sync', '--additive', '--backup'])).toMatchObject({
      additive: true,
      backup: true
    });
    
    // Testing json output
    expect(cmd.parseArgs(['sync', '--json'])).toMatchObject({ json: true });
    
    // Testing policy-only
    expect(cmd.parseArgs(['sync', '--policy-only'])).toMatchObject({ policyOnly: true });
  });
});
