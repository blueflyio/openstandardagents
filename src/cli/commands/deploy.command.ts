import { Command } from 'commander';
export const deployCommand = new Command('deploy')
  .description('DEPRECATED: Use agent-buildkit deploy')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa deploy\nreplacement=agent-buildkit deploy\nproxy_allowed=false\nreason=OSSA does not own runtime deployment');
    process.exit(2);
  });
