import { Command } from 'commander';
export const runCommand = new Command('run')
  .description('DEPRECATED: Use dragonfly run')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa run\nreplacement=dragonfly run\nproxy_allowed=false\nreason=OSSA does not own execution spawning');
    process.exit(2);
  });
