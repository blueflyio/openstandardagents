import { Command } from 'commander';

export const memoryCommand = new Command('memory')
  .description('DEPRECATED: Use context-cli memory')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa memory\nreplacement=context-cli memory\nproxy_allowed=false\nreason=OSSA does not own memory state');
    process.exit(2);
  });

export function registerMemoryCommand(program: Command): void {
  program.addCommand(memoryCommand);
}
