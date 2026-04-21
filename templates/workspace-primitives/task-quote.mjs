#!/usr/bin/env node
/**
 * OSSA Task Quote Broker (Preflight)
 * Computes execution profile, projected tokens, and cheapest route before execution.
 * Aligns output fields to ai.json.execution_semantics.preflight_contract.
 */

import { buildTaskQuote, getExecutionEconomics, readPlatformConfig, validateTaskQuote } from './lib/economics.mjs';

const args = process.argv.slice(2).filter((arg) => arg !== '--json');
const task = args.join(' ') || 'validate workspace health';

const platform = readPlatformConfig();
const economics = getExecutionEconomics(platform);
const quote = buildTaskQuote(task, platform);
const validation = validateTaskQuote(platform, quote);

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ quote, validation }, null, 2));
  process.exit(validation.ok ? 0 : 1);
}

console.log('\n══ OSSA Task Quote ══');
console.log(`Task: ${task}`);
console.log(`Profile: ${quote.selected_execution_profile}`);
console.log(`Est. Cost Ceiling: ${quote.projected_cost_ceiling ?? 'n/a'} ${quote.cost_unit}`);
console.log(`Approval: ${quote.approval_requirement ? 'REQUIRED' : 'AUTOMATIC'}`);
console.log(`Route: ${quote.cheapest_valid_route}`);
console.log(`Replay Packet: ${quote.replay_packet_requirement ? 'REQUIRED' : 'OPTIONAL'}`);
console.log(`Validation: ${validation.ok ? 'PASSED' : `FAILED (${validation.errors.join('; ')})`}`);
console.log('═════════════════════\n');

process.exit(validation.ok ? 0 : 1);
