import { Command } from 'commander';
export const publishCommand = new Command('publish')
  .description('DEPRECATED: Use duadp publish')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa publish\nreplacement=duadp publish\nproxy_allowed=false\nreason=OSSA does not own marketplace publishing');
    process.exit(2);
  });
