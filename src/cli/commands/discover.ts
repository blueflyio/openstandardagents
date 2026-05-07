import { Command } from 'commander';
export const discoverCommand = new Command('discover')
  .description('DEPRECATED: Use duadp discover')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa discover\nreplacement=duadp discover\nproxy_allowed=false\nreason=OSSA does not own network discovery');
    process.exit(2);
  });
