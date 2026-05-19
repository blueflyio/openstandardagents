import { Command } from 'commander';
import chalk from 'chalk';
import * as fs from 'fs/promises';
import * as path from 'path';
import { container } from '../../di-container.js';
import { RegistryService } from '../../services/registry.service.js';
import { ManifestRepository } from '../../repositories/manifest.repository.js';
import { OssaAgent } from '../../types/index.js';
import yaml from 'yaml';
import {
  addGlobalOptions,
  addMutationOptions,
  shouldUseColor,
  ExitCode,
} from '../utils/standard-options.js';

export const publishCommand = new Command('publish')
  .description(
    'Publish an OSSA agent to the registry (local or remote DUADP node)'
  )
  .argument('<manifest>', 'Path to OSSA manifest file')
  .option(
    '-v, --version <version>',
    'Version to publish (defaults to manifest version)'
  )
  .option('-r, --registry <path>', 'Registry path (defaults to .ossa-registry)')
  .option(
    '--remote <url>',
    'Publish to a remote DUADP node (e.g., https://discover.duadp.org)'
  )
  .option(
    '--token <token>',
    'Bearer token for remote DUADP node authentication'
  );

// Apply production-grade standard options
addGlobalOptions(publishCommand);
addMutationOptions(publishCommand);

publishCommand.action(
  async (
    manifestPath: string,
    options: {
      version?: string;
      registry?: string;
      remote?: string;
      token?: string;
      verbose?: boolean;
      quiet?: boolean;
      dryRun?: boolean;
      color?: boolean;
      json?: boolean;
    }
  ) => {
    console.error(`DEPRECATED_COMMAND
old=ossa publish
replacement=duadp publish
proxy_allowed=false
reason=OSSA does not own runtime discovery or publication`);
    process.exit(2);

  }
);
