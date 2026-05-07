import { Command } from 'commander';
export const policyCommand = new Command('policy')
  .description('DEPRECATED: Use contractplane-sdk policy')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa policy\nreplacement=contractplane-sdk policy\nproxy_allowed=false\nreason=OSSA does not own policy decisions');
    process.exit(2);
  });
