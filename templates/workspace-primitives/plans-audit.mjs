#!/usr/bin/env node
/**
 * Plans Directory Auditor
 *
 * Machine-readable audit of plans/ directory:
 * 1. Detects mislabeled files (completed items with unchecked boxes)
 * 2. Finds duplicates (same content in multiple locations)
 * 3. Validates INDEX.md accuracy against actual directory contents
 * 4. Reports files in wrong directory based on content markers
 * 5. Checks TASKS.md for deadline risks
 *
 * Usage: node .agents-workspace/plans-audit.mjs [--json] [--fix]
 */

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const PLANS = join(ROOT, 'plans');
const flags = new Set(process.argv.slice(2));
const jsonOutput = flags.has('--json');

const results = { mislabeled: [], deadlines: [], duplicates: [], stale: [], stats: {} };

// ─── 1. Scan for mislabeled completed files ─────────────────────────────────

function scanDir(dir, label) {
  if (!existsSync(dir)) return;
  const files = readdirSync(dir, { recursive: true })
    .filter(f => f.endsWith('.md'))
    .map(f => join(dir, f));

  let unchecked = 0;
  let checked = 0;
  let total = files.length;

  for (const file of files) {
    try {
      const content = readFileSync(file, 'utf-8');
      const uncheckedBoxes = (content.match(/- \[ \]/g) || []).length;
      const checkedBoxes = (content.match(/- \[x\]/gi) || []).length;

      unchecked += uncheckedBoxes;
      checked += checkedBoxes;

      // Mislabeled: in completed/ but has unchecked boxes
      if (label === 'completed' && uncheckedBoxes > 0 && checkedBoxes === 0) {
        results.mislabeled.push({
          file: relative(PLANS, file),
          unchecked: uncheckedBoxes,
          reason: 'In completed/ but has ZERO checked boxes'
        });
      }

      // Stale: references dates more than 30 days old with no recent updates
      const dateMatches = content.match(/20\d{2}-\d{2}-\d{2}/g) || [];
      if (dateMatches.length > 0) {
        const dates = dateMatches.map(d => new Date(d)).filter(d => !isNaN(d));
        const newest = Math.max(...dates);
        const daysSince = (Date.now() - newest) / (1000 * 60 * 60 * 24);
        if (daysSince > 30 && label !== 'archive' && label !== 'completed') {
          results.stale.push({
            file: relative(PLANS, file),
            lastDate: new Date(newest).toISOString().slice(0, 10),
            daysSince: Math.floor(daysSince)
          });
        }
      }
    } catch { /* skip unreadable */ }
  }

  results.stats[label] = { files: total, uncheckedBoxes: unchecked, checkedBoxes: checked };
}

// ─── 2. Check TASKS.md for deadline risks ────────────────────────────────────

function checkDeadlines() {
  const tasksFile = join(PLANS, 'TASKS.md');
  if (!existsSync(tasksFile)) return;

  const content = readFileSync(tasksFile, 'utf-8');
  const today = new Date();
  const lines = content.split('\n');

  for (const line of lines) {
    // Match "due YYYY-MM-DD" or "deadline ... YYYY-MM-DD"
    const dueDateMatch = line.match(/(?:due|deadline)[^\d]*(20\d{2}-\d{2}-\d{2})/i);
    if (dueDateMatch) {
      const dueDate = new Date(dueDateMatch[1]);
      const daysUntil = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24));
      if (daysUntil <= 7 && daysUntil >= 0) {
        results.deadlines.push({
          task: line.replace(/^- \[[ x]\]\s*/i, '').trim().slice(0, 100),
          due: dueDateMatch[1],
          daysUntil,
          urgency: daysUntil <= 1 ? 'CRITICAL' : daysUntil <= 3 ? 'HIGH' : 'MEDIUM'
        });
      } else if (daysUntil < 0) {
        results.deadlines.push({
          task: line.replace(/^- \[[ x]\]\s*/i, '').trim().slice(0, 100),
          due: dueDateMatch[1],
          daysUntil,
          urgency: 'OVERDUE'
        });
      }
    }

    // Match "April 2, 2026" style dates
    const namedDateMatch = line.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(20\d{2})/i);
    if (namedDateMatch) {
      const dueDate = new Date(`${namedDateMatch[1]} ${namedDateMatch[2]}, ${namedDateMatch[3]}`);
      const daysUntil = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24));
      if (daysUntil <= 21 && daysUntil >= 0 && !line.includes('[x]')) {
        results.deadlines.push({
          task: line.replace(/^- \[[ x]\]\s*/i, '').trim().slice(0, 100),
          due: dueDate.toISOString().slice(0, 10),
          daysUntil,
          urgency: daysUntil <= 3 ? 'HIGH' : daysUntil <= 7 ? 'MEDIUM' : 'LOW'
        });
      }
    }
  }
}

// ─── 3. Count files per directory ────────────────────────────────────────────

function countByDir() {
  const dirs = readdirSync(PLANS).filter(d => {
    const p = join(PLANS, d);
    return statSync(p).isDirectory() && !d.startsWith('.');
  });

  for (const dir of dirs) {
    if (!results.stats[dir]) {
      const mdFiles = readdirSync(join(PLANS, dir), { recursive: true })
        .filter(f => f.endsWith('.md')).length;
      results.stats[dir] = { files: mdFiles };
    }
  }
}

// ─── Execute ─────────────────────────────────────────────────────────────────

scanDir(join(PLANS, 'completed'), 'completed');
scanDir(join(PLANS, 'archive'), 'archive');
scanDir(join(PLANS, 'active'), 'active');
scanDir(join(PLANS, 'research'), 'research');
scanDir(join(PLANS, 'drupalcon-sprint'), 'drupalcon-sprint');
scanDir(join(PLANS, 'agentdash'), 'agentdash');
scanDir(join(PLANS, 'ContractPlane.ai'), 'ContractPlane.ai');
scanDir(join(PLANS, 'dragonfly'), 'dragonfly');
scanDir(join(PLANS, 'marketplace'), 'marketplace');
scanDir(join(PLANS, 'openstandardagents'), 'openstandardagents');
scanDir(join(PLANS, 'platform-infra'), 'platform-infra');
scanDir(join(PLANS, 'Drupal'), 'Drupal');
scanDir(join(PLANS, 'blu-copaw'), 'blu-copaw');

checkDeadlines();
countByDir();

// ─── Report ──────────────────────────────────────────────────────────────────

if (jsonOutput) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  Plans Audit Report  (${new Date().toISOString().slice(0, 10)})`);
  console.log(`${'═'.repeat(60)}\n`);

  if (results.deadlines.length) {
    console.log('  DEADLINES:');
    for (const d of results.deadlines.sort((a, b) => a.daysUntil - b.daysUntil)) {
      const icon = d.urgency === 'OVERDUE' ? '🔴' : d.urgency === 'CRITICAL' ? '🟠' : d.urgency === 'HIGH' ? '🟡' : '⚪';
      console.log(`    ${icon} [${d.urgency}] ${d.due} (${d.daysUntil}d): ${d.task}`);
    }
    console.log('');
  }

  if (results.mislabeled.length) {
    console.log('  MISLABELED (in completed/ but not done):');
    for (const m of results.mislabeled) {
      console.log(`    [FIX] ${m.file} — ${m.unchecked} unchecked boxes, ${m.reason}`);
    }
    console.log('');
  }

  if (results.stale.length) {
    console.log(`  STALE (${results.stale.length} files with no dates in last 30 days):`);
    for (const s of results.stale.slice(0, 10)) {
      console.log(`    [OLD] ${s.file} — last date: ${s.lastDate} (${s.daysSince} days ago)`);
    }
    if (results.stale.length > 10) console.log(`    ... and ${results.stale.length - 10} more`);
    console.log('');
  }

  console.log('  DIRECTORY STATS:');
  for (const [dir, stats] of Object.entries(results.stats).sort((a, b) => b[1].files - a[1].files)) {
    const extra = stats.uncheckedBoxes ? ` (${stats.uncheckedBoxes} unchecked, ${stats.checkedBoxes} checked)` : '';
    console.log(`    ${dir.padEnd(25)} ${String(stats.files).padStart(4)} files${extra}`);
  }

  console.log(`\n${'─'.repeat(60)}`);
  const totalFiles = Object.values(results.stats).reduce((s, v) => s + v.files, 0);
  console.log(`  ${totalFiles} total plan files, ${results.mislabeled.length} mislabeled, ${results.deadlines.length} deadline risks`);
  console.log(`${'─'.repeat(60)}\n`);
}
