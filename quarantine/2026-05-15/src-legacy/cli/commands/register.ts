/**
 * OSSA Register Command
 * Register OSSA agent to Agent Protocol registry
 *
 * SOLID Principles:
 * - Uses shared output utilities (DRY)
 * - Single Responsibility: Only handles agent registration
 * - Dependency Injection: Uses container for services
 */

import chalk from 'chalk';
import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import * as yaml from 'yaml';
import { container } from '../../di-container.js';
import { ManifestRepository } from '../../repositories/manifest.repository.js';
import { ValidationService } from '../../services/validation.service.js';
import {
  outputJSON,
  handleCommandError,
  printSuccess,
  printError,
  printInfo,
} from '../utils/index.js';
import type { Capability } from '../../types/index.js';
import {
  addGlobalOptions,
  addRegistryOptions,
  shouldUseColor,
  ExitCode,
} from '../utils/standard-options.js';

/**
 * Agent ID Card - Digital identity for registered agents
 */
interface AgentIDCard {
  gaid: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  license?: string;
  tags?: string[];
  homepage?: string;
  repository?: string;
  capabilities?: string[];
  signature: string;
  timestamp: string;
}

export const registerCommand = new Command('register')
  .argument('<manifest-file>', 'Path to OSSA manifest file (YAML or JSON)')
  .option(
    '-o, --output <path>',
    'Custom path for agent ID card',
    'agent-card.yaml'
  )
  .description('Register OSSA agent to Agent Protocol registry');

// Apply production-grade standard options
addGlobalOptions(registerCommand);
addRegistryOptions(registerCommand);

registerCommand.action(
  async (
    manifestFile: string,
    options: {
      output?: string;
      registry?: string;
      apiKey?: string;
      verbose?: boolean;
      quiet?: boolean;
      json?: boolean;
      color?: boolean;
    }
  ) => {
    console.error(`DEPRECATED_COMMAND
old=ossa register
replacement=duadp register
proxy_allowed=false
reason=OSSA does not own runtime discovery or publication`);
    process.exit(2);

  }
);
