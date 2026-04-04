#!/usr/bin/env node
/**
 * validate-mcp-readiness.mjs
 *
 * Verifies that required MCP server entries are present in both Codex config
 * files and that core MCP/DUADP endpoints respond as expected.
 *
 * Usage:
 *   node .agents-workspace/validate-mcp-readiness.mjs
 *   node .agents-workspace/validate-mcp-readiness.mjs --json
 */

import { accessSync, constants, existsSync, readFileSync } from 'node:fs';
import { delimiter } from 'node:path';

const jsonOutput = process.argv.includes('--json');
const results = { pass: [], warn: [], fail: [] };

const REQUIRED_DOCS = [
  '/Users/flux423/.codex/config.toml',
  '/Users/flux423/.codex/.mcp.json',
  '/Volumes/AgentPlatform/config/SOD/04-application-services.md',
  './AGENTS.md',
  './CLAUDE.md',
  './llms.txt',
];

const REQUIRED_MCPS = [
  'platform-mcp',
  'platform-gkg',
  'duadp',
  'glab',
  'ossa',
  'playwright',
  'filesystem-global',
];

const ENDPOINT_CHECKS = [
  { url: 'https://mcp.blueflyagents.com/sse', expectType: 'text/event-stream' },
  { url: 'https://gkg.blueflyagents.com/mcp/sse', expectType: 'text/event-stream' },
  { url: 'https://discover.duadp.org/mcp', expectType: 'text/event-stream' },
  { url: 'https://discover.duadp.org/.well-known/duadp.json', expectType: 'application/json' },
  { url: 'https://marketplace.blueflyagents.com/api/v1/discovery', expectType: 'application/json' },
  { url: 'https://plugins.blueflyagents.com/' },
];

function pass(message) { results.pass.push(message); }
function warn(message) { results.warn.push(message); }
function fail(message) { results.fail.push(message); }

function isExecutable(command) {
  const paths = (process.env.PATH || '').split(delimiter);
  for (const p of paths) {
    const target = `${p}/${command}`;
    try {
      accessSync(target, constants.X_OK);
      return true;
    } catch {
      // continue
    }
  }
  return false;
}

function resolvePath(path) {
  return path.startsWith('./') ? new URL(path, `file://${process.cwd()}/`).pathname : path;
}

function summarizeAndExit() {
  if (jsonOutput) {
    const workingMCPs = REQUIRED_MCPS.filter((name) => !results.fail.some((m) => m.includes(`MCP ${name}:`)));
    const brokenMCPs = REQUIRED_MCPS.filter((name) => results.fail.some((m) => m.includes(`MCP ${name}:`)));
    console.log(JSON.stringify({
      ...results,
      working_mcp: workingMCPs,
      broken_mcp: brokenMCPs,
      ok: results.fail.length === 0,
    }, null, 2));
  } else {
    console.log('\nMCP Readiness');
    console.log('='.repeat(20));
    if (results.fail.length) {
      console.log('\nFAIL');
      for (const m of results.fail) console.log(`  - ${m}`);
    }
    if (results.warn.length) {
      console.log('\nWARN');
      for (const m of results.warn) console.log(`  - ${m}`);
    }
    if (results.pass.length) {
      console.log('\nPASS');
      for (const m of results.pass) console.log(`  - ${m}`);
    }

    const workingMCPs = REQUIRED_MCPS.filter((name) => !results.fail.some((m) => m.includes(`MCP ${name}:`)));
    const brokenMCPs = REQUIRED_MCPS.filter((name) => results.fail.some((m) => m.includes(`MCP ${name}:`)));
    console.log('\nWorking MCPs:', workingMCPs.join(', ') || '(none)');
    console.log('Broken MCPs:', brokenMCPs.join(', ') || '(none)');
    console.log(
      'Next config action:',
      brokenMCPs.length ? 'Fix missing/misaligned MCP entries before tool-heavy runs.' : 'No config edits required.'
    );
    console.log('');
  }

  process.exit(results.fail.length ? 1 : 0);
}

for (const docPathRaw of REQUIRED_DOCS) {
  const docPath = resolvePath(docPathRaw);
  if (existsSync(docPath)) pass(`required file present: ${docPathRaw}`);
  else fail(`required file missing: ${docPathRaw}`);
}

let mcpJson;
let configToml = '';
try {
  mcpJson = JSON.parse(readFileSync('/Users/flux423/.codex/.mcp.json', 'utf8'));
  pass('parsed ~/.codex/.mcp.json');
} catch (e) {
  fail(`cannot parse ~/.codex/.mcp.json: ${e.message}`);
}

try {
  configToml = readFileSync('/Users/flux423/.codex/config.toml', 'utf8');
  pass('read ~/.codex/config.toml');
} catch (e) {
  fail(`cannot read ~/.codex/config.toml: ${e.message}`);
}

if (mcpJson && mcpJson.mcpServers && configToml) {
  for (const name of REQUIRED_MCPS) {
    const jsonEntry = mcpJson.mcpServers[name];
    if (!jsonEntry) {
      fail(`MCP ${name}: missing in ~/.codex/.mcp.json`);
      continue;
    }
    pass(`MCP ${name}: present in ~/.codex/.mcp.json`);

    const sectionRegex = new RegExp(`^\\[mcp_servers\\.${name}\\]`, 'm');
    if (!sectionRegex.test(configToml)) {
      fail(`MCP ${name}: missing [mcp_servers.${name}] in ~/.codex/config.toml`);
    } else {
      pass(`MCP ${name}: present in ~/.codex/config.toml`);
    }

    if (jsonEntry.command) {
      if (jsonEntry.command.startsWith('/')) {
        if (existsSync(jsonEntry.command)) pass(`MCP ${name}: command path exists (${jsonEntry.command})`);
        else fail(`MCP ${name}: command path missing (${jsonEntry.command})`);
      } else if (isExecutable(jsonEntry.command)) {
        pass(`MCP ${name}: command is executable (${jsonEntry.command})`);
      } else {
        fail(`MCP ${name}: command not found in PATH (${jsonEntry.command})`);
      }
    }

    if (name === 'ossa' && Array.isArray(jsonEntry.args) && jsonEntry.args[0]?.startsWith('/')) {
      if (existsSync(jsonEntry.args[0])) pass(`MCP ossa: server script exists (${jsonEntry.args[0]})`);
      else fail(`MCP ossa: server script missing (${jsonEntry.args[0]})`);
    }
  }
}

if (existsSync('/Volumes/AgentPlatform/.env.local')) {
  pass('/Volumes/AgentPlatform/.env.local mounted for glab wrapper');
} else {
  warn('/Volumes/AgentPlatform/.env.local not mounted; glab wrapper may fail');
}

for (const endpoint of ENDPOINT_CHECKS) {
  try {
    const response = await fetch(endpoint.url, { signal: AbortSignal.timeout(8000) });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (response.status !== 200) {
      fail(`endpoint ${endpoint.url}: expected HTTP 200, got ${response.status}`);
      continue;
    }

    if (endpoint.expectType && !contentType.includes(endpoint.expectType)) {
      fail(`endpoint ${endpoint.url}: expected content-type containing "${endpoint.expectType}", got "${contentType || 'none'}"`);
      continue;
    }

    pass(`endpoint ${endpoint.url}: HTTP 200 (${contentType || 'unknown content-type'})`);
  } catch (e) {
    fail(`endpoint ${endpoint.url}: request failed (${e.name}: ${e.message})`);
  }
}

summarizeAndExit();
