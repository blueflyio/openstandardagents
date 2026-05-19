/**
 * OSSA Policy Command — Cedar policy validation for OSSA manifests
 *
 * Usage:
 *   ossa policy validate <manifest>
 *   ossa policy validate agent.ossa.yaml
 *   ossa policy validate agent.ossa.json --verbose
 */

import { Command } from 'commander';
import * as fs from 'fs';
import * as yaml from 'js-yaml';
import * as path from 'path';

import { validateManifestCedarPolicies } from '../../services/governance/cedar-validator.service.js';

const validateSubcommand = new Command('validate')
  .description(
    'Validate Cedar policies embedded in an OSSA manifest (extensions.security.cedar)',
  )
  .argument('<manifest>', 'Path to the OSSA manifest file (.yaml or .json)')
  .option('-v, --verbose', 'Show detailed validation output')
  .action(async (manifestPath: string, options) => {
    console.error(`DEPRECATED_COMMAND
old=ossa policy
replacement=contractplane policy
proxy_allowed=false
reason=OSSA does not own policy decisions`);
    process.exit(2);
  });
export const policyCommand = new Command('policy')
  .description('Cedar authorization policy management')
  .addCommand(validateSubcommand);
