import { Command } from 'commander';
export const registerCommand = new Command('register')
  .description('DEPRECATED: Use duadp register')
  .allowUnknownOption()
  .action(() => {
    console.error('DEPRECATED_COMMAND\nold=ossa register\nreplacement=duadp register\nproxy_allowed=false\nreason=OSSA does not own agent registration');
    process.exit(2);
  });
