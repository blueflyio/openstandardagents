/**
 * OSSA Run Command
 * Run an OSSA agent interactively
 */

import chalk from 'chalk';
import { Command } from 'commander';
import * as readline from 'readline';
import { container } from '../../di-container.js';
import { ManifestRepository } from '../../repositories/manifest.repository.js';
import { ValidationService } from '../../services/validation.service.js';
import { OpenAIAdapter } from '../../services/runtime/openai.adapter.js';
import { getRuntimeDefaults } from '../../config/defaults.js';
import {
  formatValidationErrors,
  formatErrorCompact,
} from '../utils/error-formatter.js';
import { ConfigurationError, isOssaError } from '../../errors/index.js';
import { logger } from '../../utils/logger.js';
// SchemaVersion not used in this file

export const runCommand = new Command('run')
  .argument('<path>', 'Path to OSSA agent manifest (YAML or JSON)')
  .option(
    '-r, --runtime <runtime>',
    'Runtime adapter (openai)',
    getRuntimeDefaults().defaultRuntime
  )
  .option('-v, --verbose', 'Verbose output with tool calls')
  .option('--no-validate', 'Skip validation before running')
  .option('-m, --message <message>', 'Single message mode (non-interactive)')
  .option(
    '--max-turns <turns>',
    'Maximum tool call turns',
    String(getRuntimeDefaults().maxTurns)
  )
  .description('Run an OSSA agent interactively')
  .action(
    async (
      path: string,
      options: {
        runtime: string;
        verbose?: boolean;
        validate?: boolean;
        message?: string;
        maxTurns: string;
      }
    ) => {
      console.error(`DEPRECATED_COMMAND
old=ossa run
replacement=blu execute
proxy_allowed=false
reason=OSSA does not execute runtime agents`);
      process.exit(2);

    }
  );
