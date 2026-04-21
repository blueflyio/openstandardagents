#!/usr/bin/env node
/**
 * generate-wiki-skills.mjs
 * 
 * Reads the technical-docs wiki worktree, generates one OSSA SKILL.md per
 * category, registers each category as a Zotero collection, and publishes
 * all skills to DUADP discover.duadp.org.
 * 
 * Run: node .agents-workspace/generate-wiki-skills.mjs [--dry-run] [--zotero] [--duadp]
 * 
 * Flags:
 *   --dry-run   Generate SKILL.md files only, no network calls
 *   --zotero    Also register Zotero collections (requires ZOTERO_API_KEY + ZOTERO_USER_ID)
 *   --duadp     Also register skills to DUADP (requires DUADP_URL)
 *   --all       Run full pipeline: generate + zotero + duadp
 */

import { readdir, readFile, writeFile, mkdir, stat } from 'fs/promises';
import { join, relative, basename, extname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const WORKSPACE_ROOT = join(__dirname, '..');

// ── Config ─────────────────────────────────────────────────────────────────

const WIKI_ROOT = join(WORKSPACE_ROOT, 'worktrees/technical-docs-wiki/main');
const SKILLS_OUT = join(WORKSPACE_ROOT, 'worktrees/ai-marketplace/chore-p4-ossa-version-bump/skills/wiki-knowledge');
const WIKI_GITLAB_URL = 'https://gitlab.com/blueflyio/agent-platform/technical-docs/-/wikis';
const DUADP_URL = process.env.DUADP_URL || 'https://discover.duadp.org';
const ZOTERO_API_KEY = process.env.ZOTERO_API_KEY;
const ZOTERO_USER_ID = process.env.ZOTERO_USER_ID;
const ZOTERO_BASE = process.env.ZOTERO_URL || 'https://zotero.blueflyagents.com';

// Categories to skip (non-knowledge folders)
const SKIP_DIRS = new Set(['.git', '.gitlab', '.claude', 'dist', 'node_modules']);

// Human-readable category descriptions
const CATEGORY_META = {
  'infrastructure':           { desc: 'Cloudflare tunnels, NAS services, networking, Oracle, Tailscale, monitoring', tags: ['infrastructure', 'networking', 'devops'] },
  'developer-guides':         { desc: 'How-to guides, MCP generator, npm packages, worktrees, troubleshooting, workflows', tags: ['developer', 'guides', 'typescript', 'drupal'] },
  'Architecture':             { desc: 'Platform architecture decisions, ADRs, service design, system diagrams', tags: ['architecture', 'design', 'adr'] },
  'api-reference':            { desc: 'REST API reference, OpenAPI specs, endpoint documentation, auth patterns', tags: ['api', 'openapi', 'rest'] },
  'research':                 { desc: 'Active research: NIST/CAISI, pnpm, PAIT, OSSA implementation, platform strategy', tags: ['research', 'nist', 'ossa', 'strategy'] },
  'research-archive':         { desc: 'Archived research documents and historical platform decisions', tags: ['research', 'archive'] },
  'security-and-compliance':  { desc: 'Cedar policies, zero-trust mesh, OSSA compliance, SOC2 controls', tags: ['security', 'cedar', 'compliance', 'zero-trust'] },
  'standards':                { desc: 'Coding standards: PHP, TypeScript, Drupal, OpenAPI, git conventions', tags: ['standards', 'php', 'typescript', 'drupal'] },
  'operations':               { desc: 'Runbooks, deployment procedures, incident response, monitoring, CI/CD', tags: ['operations', 'runbooks', 'deployment'] },
  'drupal':                   { desc: 'Drupal integration, OSSA extension, agent-marketplace Drupal module, dragonfly_client', tags: ['drupal', 'cms', 'php'] },
  'policies':                 { desc: 'Platform policies, access control, data governance, GDPR, usage policies', tags: ['policies', 'governance', 'access-control'] },
  'reports':                  { desc: 'Platform reports, audit logs, compliance reports, health dashboards', tags: ['reports', 'audit', 'compliance'] },
  'projects':                 { desc: 'Project-specific documentation, roadmaps, sprint plans, project charters', tags: ['projects', 'roadmap', 'planning'] },
  'integrations':             { desc: 'Third-party integrations: n8n, Flowise, LangFlow, Zotero, Obsidian', tags: ['integrations', 'n8n', 'workflow'] },
  'kagent':                   { desc: 'Kubernetes agent (kagent) setup, K8s operator, cluster management', tags: ['kagent', 'kubernetes', 'k8s'] },
  'action-items':             { desc: 'Platform-wide action items, technical debt tracking, open decisions', tags: ['action-items', 'planning'] },
  '00-for-ai-assistants':     { desc: 'AI assistant context, platform instructions, agent onboarding, workspace rules', tags: ['ai-assistants', 'context', 'onboarding'] },
  'standards':                { desc: 'Engineering standards for TypeScript, PHP, Drupal, API design, git', tags: ['standards', 'engineering'] },
};

// ── Helpers ────────────────────────────────────────────────────────────────

async function listDocs(dir) {
  const results = [];
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      if (SKIP_DIRS.has(e.name)) continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        results.push(...await listDocs(full));
      } else if (e.isFile() && extname(e.name) === '.md') {
        results.push(full);
      }
    }
  } catch { /* empty dir */ }
  return results;
}

function deriveTriggersFromDocs(docs, category) {
  // Extract meaningful keywords from filenames
  const keywords = new Set();
  for (const doc of docs.slice(0, 30)) {
    const name = basename(doc, '.md')
      .replace(/[-_]/g, ' ')
      .toLowerCase()
      .split(' ')
      .filter(w => w.length > 3);
    name.forEach(w => keywords.add(w));
  }
  const meta = CATEGORY_META[category];
  const extra = meta?.tags ?? [];
  return [...new Set([...extra, ...Array.from(keywords).slice(0, 8)])].slice(0, 10).join('|');
}

function generateSkillMd(category, docs, zoteroCollectionKey) {
  const meta = CATEGORY_META[category] ?? { desc: `${category} documentation`, tags: [category] };
  const triggers = deriveTriggersFromDocs(docs, category);
  const docList = docs
    .slice(0, 40)
    .map(d => `- \`${relative(WIKI_ROOT, d)}\``)
    .join('\n');
  const moreCount = docs.length > 40 ? `\n_...and ${docs.length - 40} more_` : '';
  const zoteroSection = zoteroCollectionKey
    ? `\n## Zotero Collection\n\nKey: \`${zoteroCollectionKey}\`  \nURL: ${ZOTERO_BASE}/api/collections/${zoteroCollectionKey}/items\n\nAll wiki documents in this category are cataloged as Zotero items for citation and research management.\n`
    : '';

  return `---
name: wiki-${category}
description: "${meta.desc} — ${docs.length} docs from technical-docs.wiki"
version: "1.0.0"
category: wiki-knowledge
wiki_source: "${WIKI_GITLAB_URL}/${category}"
tags: [${meta.tags.map(t => `"${t}"`).join(', ')}, "wiki-knowledge"]
triggers:
  - pattern: "${triggers}"
    priority: high
allowed-tools:
  - Read
  - WebFetch
---

# ${category} — Wiki Knowledge Skill

**Source**: [technical-docs.wiki/${category}](${WIKI_GITLAB_URL}/${category})  
**Documents**: ${docs.length}  
**Local path**: \`worktrees/technical-docs-wiki/main/${category}/\`

## Description

${meta.desc}

## How to Retrieve (Dynamic On-the-Fly)

Call the \`wiki_knowledge_fetch\` MCP tool on \`mcp.blueflyagents.com\`:

\`\`\`json
{ "category": "${category}", "query": "<your topic>" }
\`\`\`

Or read directly:
\`\`\`bash
ls worktrees/technical-docs-wiki/main/${category}/
\`\`\`
${zoteroSection}
## Document Index

${docList}${moreCount}

## Related Skills

- \`wiki-aggregator\` — sync and manage wiki pages
- \`wiki-nas\` — NAS research library and Zotero
- \`research\` — cross-source knowledge search
`;
}

// ── Zotero Integration ─────────────────────────────────────────────────────

async function getOrCreateZoteroCollection(name) {
  if (!ZOTERO_API_KEY || !ZOTERO_USER_ID) return null;

  const headers = {
    'Zotero-API-Key': ZOTERO_API_KEY,
    'Content-Type': 'application/json',
  };

  // Check if collection exists
  const listRes = await fetch(`${ZOTERO_BASE}/api/users/${ZOTERO_USER_ID}/collections`, { headers }).catch(() => null);
  if (!listRes?.ok) {
    console.warn(`  Zotero unreachable (${listRes?.status}), skipping collection for ${name}`);
    return null;
  }

  const collections = await listRes.json().catch(() => []);
  const existing = collections.find(c => c.data?.name === `wiki-knowledge-${name}`);
  if (existing) {
    console.log(`  Zotero collection exists: wiki-knowledge-${name} (${existing.key})`);
    return existing.key;
  }

  // Create collection under a parent "BLUEFLY-WIKI-BIBLE" collection
  const parentRes = await fetch(`${ZOTERO_BASE}/api/users/${ZOTERO_USER_ID}/collections`, {
    method: 'POST',
    headers,
    body: JSON.stringify([{ name: 'BLUEFLY-WIKI-BIBLE' }]),
  }).catch(() => null);

  const parentKey = (await parentRes?.json().catch(() => [{}]))[0]?.key ?? null;

  const createRes = await fetch(`${ZOTERO_BASE}/api/users/${ZOTERO_USER_ID}/collections`, {
    method: 'POST',
    headers,
    body: JSON.stringify([{
      name: `wiki-knowledge-${name}`,
      parentCollection: parentKey,
    }]),
  }).catch(() => null);

  const created = await createRes?.json().catch(() => [{}]);
  const key = created[0]?.key ?? null;
  if (key) console.log(`  Zotero: created collection wiki-knowledge-${name} (${key})`);
  else console.warn(`  Zotero: failed to create collection for ${name}`);
  return key;
}

async function registerZoteroItem(collectionKey, doc) {
  if (!ZOTERO_API_KEY || !ZOTERO_USER_ID || !collectionKey) return;
  const title = basename(doc, '.md').replace(/[-_]/g, ' ');
  const url = `${WIKI_GITLAB_URL}/${relative(WIKI_ROOT, doc).replace('.md', '')}`;
  await fetch(`${ZOTERO_BASE}/api/users/${ZOTERO_USER_ID}/items`, {
    method: 'POST',
    headers: { 'Zotero-API-Key': ZOTERO_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify([{
      itemType: 'webpage',
      title,
      url,
      collections: [collectionKey],
      tags: [{ tag: 'wiki-knowledge' }, { tag: 'bluefly-platform' }],
    }]),
  }).catch(() => {});
}

// ── DUADP Registration ─────────────────────────────────────────────────────

async function registerDUADP(skill) {
  const res = await fetch(`${DUADP_URL}/api/v1/ingest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiVersion: 'ossa/v0.5.0',
      kind: 'Skill',
      metadata: {
        name: skill.name,
        namespace: 'wiki-knowledge',
        version: '1.0.0',
        tags: skill.tags,
        source: skill.wiki_source,
        zotero_collection: skill.zoteroKey ?? null,
      },
      spec: {
        description: skill.desc,
        doc_count: skill.docCount,
        wiki_path: skill.category,
        retrieval_tool: 'wiki_knowledge_fetch',
        retrieval_endpoint: 'https://mcp.blueflyagents.com',
      },
    }),
  }).catch(e => ({ ok: false, status: 0, _err: e.message }));

  if (res?.ok) console.log(`  DUADP: registered ${skill.name}`);
  else console.warn(`  DUADP: failed ${skill.name} (${res?.status ?? res?._err})`);
}

// ── Main ───────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const DO_ZOTERO = args.includes('--zotero') || args.includes('--all');
const DO_DUADP = args.includes('--duadp') || args.includes('--all');

async function main() {
  console.log('🔍 Reading wiki categories from', WIKI_ROOT);

  // Ensure output dir exists
  await mkdir(SKILLS_OUT, { recursive: true });

  // Get top-level category dirs
  let categories;
  try {
    const entries = await readdir(WIKI_ROOT, { withFileTypes: true });
    categories = entries
      .filter(e => e.isDirectory() && !SKIP_DIRS.has(e.name))
      .map(e => e.name);
  } catch (e) {
    console.warn('⚠️  Wiki worktree not found at', WIKI_ROOT);
    console.warn('    Run: git --git-dir=__BARE_REPOS/agent-platform/technical-docs.wiki.git worktree add worktrees/technical-docs-wiki/main main');
    process.exit(0);
  }

  console.log(`📂 Found ${categories.length} categories:`, categories.join(', '));

  const catalog = { namespace: 'wiki-knowledge', source: WIKI_GITLAB_URL, generated: new Date().toISOString(), skills: [] };

  for (const category of categories) {
    const categoryDir = join(WIKI_ROOT, category);
    const docs = await listDocs(categoryDir);
    if (docs.length === 0) { console.log(`  skip ${category} (no .md files)`); continue; }

    console.log(`\n📄 ${category}: ${docs.length} docs`);

    // Zotero
    let zoteroKey = null;
    if (DO_ZOTERO) {
      zoteroKey = await getOrCreateZoteroCollection(category);
      if (zoteroKey) {
        // Register first 20 docs as Zotero items
        for (const doc of docs.slice(0, 20)) {
          await registerZoteroItem(zoteroKey, doc);
        }
        console.log(`  Zotero: registered ${Math.min(docs.length, 20)} items`);
      }
    }

    // Generate SKILL.md
    const skillMd = generateSkillMd(category, docs, zoteroKey);
    const skillDir = join(SKILLS_OUT, category);
    await mkdir(skillDir, { recursive: true });
    const skillPath = join(skillDir, 'SKILL.md');

    if (!DRY_RUN) {
      await writeFile(skillPath, skillMd, 'utf8');
      console.log(`  ✅ Written: skills/wiki-knowledge/${category}/SKILL.md`);
    } else {
      console.log(`  [dry-run] Would write: skills/wiki-knowledge/${category}/SKILL.md`);
    }

    const skillMeta = {
      name: `wiki-${category}`,
      category,
      desc: CATEGORY_META[category]?.desc ?? category,
      doc_count: docs.length,
      wiki_source: `${WIKI_GITLAB_URL}/${category}`,
      tags: [...(CATEGORY_META[category]?.tags ?? [category]), 'wiki-knowledge'],
      zoteroKey,
    };
    catalog.skills.push({ name: skillMeta.name, category, doc_count: docs.length, wiki_path: `${category}/`, zotero_collection: zoteroKey });

    // DUADP
    if (DO_DUADP && !DRY_RUN) {
      await registerDUADP(skillMeta);
    }
  }

  // Write catalog.json
  const catalogPath = join(SKILLS_OUT, 'catalog.json');
  if (!DRY_RUN) {
    await writeFile(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');
    console.log(`\n📋 Catalog written: skills/wiki-knowledge/catalog.json (${catalog.skills.length} skills)`);
  }

  // Write top-level index SKILL.md for the whole wiki-knowledge namespace
  const indexSkill = `---
name: wiki-knowledge
description: "Bluefly Platform Agent Bible — ${catalog.skills.reduce((a, s) => a + s.doc_count, 0)} docs across ${catalog.skills.length} categories. Dynamic retrieval via wiki_knowledge_fetch MCP tool."
version: "1.0.0"
category: wiki-knowledge
wiki_source: "${WIKI_GITLAB_URL}/home"
tags: ["wiki-knowledge", "agent-bible", "platform", "bluefly"]
triggers:
  - pattern: "wiki|knowledge base|agent bible|documentation|research|platform docs"
    priority: critical
allowed-tools: [Read, WebFetch]
---

# Bluefly Platform Agent Bible

**${catalog.skills.length} categories · ${catalog.skills.reduce((a, s) => a + s.doc_count, 0)} documents**  
Source: ${WIKI_GITLAB_URL}/home

## Retrieve Knowledge On The Fly

\`\`\`json
{ "tool": "wiki_knowledge_fetch", "category": "<category>", "query": "<topic>" }
\`\`\`

## Available Categories

| Category | Docs | Wiki Path |
|----------|------|-----------|
${catalog.skills.map(s => `| \`wiki-${s.category}\` | ${s.doc_count} | [${s.category}/](${WIKI_GITLAB_URL}/${s.category}) |`).join('\n')}

## Zotero Collections

All categories are registered in Zotero under **BLUEFLY-WIKI-BIBLE** for citation management and research tracking.  
Browse: ${ZOTERO_BASE}

## Full Catalog

\`skills/wiki-knowledge/catalog.json\`
`;

  if (!DRY_RUN) {
    await writeFile(join(SKILLS_OUT, 'SKILL.md'), indexSkill, 'utf8');
    console.log('📚 Index SKILL.md written: skills/wiki-knowledge/SKILL.md');
  }

  console.log(`\n✅ Done. ${catalog.skills.length} wiki-knowledge skills generated.`);
  if (!DO_ZOTERO) console.log('   Tip: re-run with --zotero to register Zotero collections');
  if (!DO_DUADP) console.log('   Tip: re-run with --duadp to publish to discover.duadp.org');
  console.log('\nNext: cd worktrees/ai-marketplace/chore-p4-ossa-version-bump && npm run package:skills');
}

main().catch(e => { console.error(e); process.exit(1); });
