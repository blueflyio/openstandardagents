import { Command } from 'commander';

export const deployCommand = new Command('deploy')
  .description('DEPRECATED: Use agent-buildkit deploy')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa deploy\nreplacement=agent-buildkit deploy\nproxy_allowed=false\nreason=OSSA does not own runtime deployment');
    process.exit(2);
  });

export const statusCommand = new Command('status')
  .description('DEPRECATED: Use agent-buildkit status')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa status\nreplacement=agent-buildkit status\nproxy_allowed=false\nreason=OSSA does not own runtime status');
    process.exit(2);
  });

export const rollbackCommand = new Command('rollback')
  .description('DEPRECATED: Use agent-buildkit rollback')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa rollback\nreplacement=agent-buildkit rollback\nproxy_allowed=false\nreason=OSSA does not own runtime rollback');
    process.exit(2);
  });

export const stopCommand = new Command('stop')
  .description('DEPRECATED: Use agent-buildkit stop')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa stop\nreplacement=agent-buildkit stop\nproxy_allowed=false\nreason=OSSA does not own runtime stop');
    process.exit(2);
  });
