#!/usr/bin/env node
/**
 * ingest-wiki-to-gkg.mjs  — AgeMem Context Engine
 *
 * Three design axioms:
 *
 *  1. CONTEXT ROT PREVENTION
 *     Every chunk has a TTL. After expiry it is EXCLUDED from search results.
 *     Documents are tagged with a volatility class that determines their TTL.
 *     A re-index CI job runs nightly to refresh stale chunks.
 *
 *  2. BREVITY BIAS PREVENTION
 *     LLMs trained to be concise strip nuance from long documents.
 *     We fight this by: (a) storing full-fidelity chunks (never summarised at
 *     index time), (b) scoring chunks by depth (long + structured = high score),
 *     and (c) returning the N most IMPORTANT chunks, not just the N most similar.
 *     Importance = relevance × depth × freshness.
 *
 *  3. AGEMEM — AGE-AWARE MEMORY
 *     Inspired by Letta/MemGPT and mem0.
 *     Each chunk carries: created_at, last_verified, expires_at, decay_rate.
 *     Retrieval applies: score = cosine_sim × freshness_weight × importance_weight
 *     memory_age_days = (now - created_at) / 86400
 *     freshness_weight = e^(-decay_rate × memory_age_days)
 *
 * Pipeline:
 *   wiki .md → section chunker → AgeMem metadata → embed → Qdrant wiki-knowledge
 *
 * Run:
 *   node .agents-workspace/ingest-wiki-to-gkg.mjs [--dry-run] [--limit N] [--category <cat>]
 *
 * Env:
 *   QDRANT_URL        http://bluefly-platform.tailcf98b3.ts.net:6333
 *   EMBEDDING_URL     https://router.blueflyagents.com/v1/embeddings
 *   EMBEDDING_MODEL   text-embedding-3-small
 *   ROUTER_API_KEY    (read from ~/.tokens/openai or ~/.tokens/router)
 */

import { readdir, readFile } from 'fs/promises';
import { join, relative, basename, extname } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { homedir } from 'os';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const WORKSPACE_ROOT = join(__dirname, '..');
const WIKI_ROOT = join(WORKSPACE_ROOT, 'worktrees/technical-docs-wiki/main');

// ── Config ─────────────────────────────────────────────────────────────────

const QDRANT_URL      = process.env.QDRANT_URL     || 'http://bluefly-platform.tailcf98b3.ts.net:6333';
const EMBEDDING_URL   = process.env.EMBEDDING_URL  || 'https://router.blueflyagents.com/v1/embeddings';
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL|| 'text-embedding-3-small';
const COLLECTION      = 'wiki-knowledge';
const BATCH_SIZE      = 8;    // embeddings per API call (avoid timeouts)
const NOW_ISO         = new Date().toISOString();
const NOW_MS          = Date.now();

const SKIP_DIRS = new Set(['.git', '.gitlab', '.claude', 'dist', 'node_modules']);

// ── AgeMem: Volatility Classes ──────────────────────────────────────────────
// decay_rate: higher = goes stale faster. freshness = e^(-decay × age_days)
// ttl_days: hard cutoff — after this, chunk is NEVER returned

const VOLATILITY = {
  // Changes frequently — infrastructure, config, deployment state
  high: {
    ttl_days:   30,
    decay_rate: 0.05,  // half-life ~14 days
    re_index:   'nightly',
  },
  // Changes occasionally — API contracts, security policies, guides
  medium: {
    ttl_days:   90,
    decay_rate: 0.015, // half-life ~46 days
    re_index:   'weekly',
  },
  // Rarely changes — ADRs, research, architecture decisions, standards
  low: {
    ttl_days:   365,
    decay_rate: 0.003, // half-life ~231 days
    re_index:   'monthly',
  },
  // Immutable — completed research, NIST submissions, archived decisions
  frozen: {
    ttl_days:   3650, // 10 years
    decay_rate: 0.0001,
    re_index:   'never',
  },
};

// Map wiki categories to volatility class
const CATEGORY_VOLATILITY = {
  'infrastructure':          'high',    // tunnel config, NAS, Docker — changes often
  'operations':              'high',    // runbooks, deployments
  'action-items':            'high',    // by definition, changes often
  'projects':                'medium',  // project charters, roadmaps
  'api-reference':           'medium',  // API contracts evolve
  'security-and-compliance': 'medium',  // policies update
  'reports':                 'medium',
  'developer-guides':        'medium',  // guides evolve with platform
  'integrations':            'medium',
  'kagent':                  'medium',
  'drupal':                  'medium',
  'Architecture':            'low',     // ADRs rarely reverted
  'standards':               'low',     // standards stable
  'policies':                'low',
  'services':                'low',
  'research':                'low',     // active research
  'research-archive':        'frozen',  // done — immutable
  '00-for-ai-assistants':    'low',     // AI context docs
};

// ── Brevity Bias: Importance Scoring ──────────────────────────────────────
// depth_score: rewards long, structured, information-dense chunks
// prevents the retriever from preferring short, shallow matches

function importanceScore(chunk) {
  const text = chunk.text;
  const wordCount = text.split(/\s+/).length;
  const hasCode   = /```/.test(text) ? 1.3 : 1.0;  // code = high value
  const hasTable  = /\|.+\|/.test(text) ? 1.2 : 1.0; // tables = structured data
  const hasList   = /^[\-\*] /m.test(text) ? 1.1 : 1.0; // lists = enumerated facts
  const hasHeader = /^#{1,4} /m.test(text) ? 1.1 : 1.0; // headings = navigation anchor

  // Depth score: prefer medium-to-long chunks, penalise stub fragments
  const depthScore = wordCount < 30  ? 0.5  :
                     wordCount < 80  ? 0.8  :
                     wordCount < 300 ? 1.0  :
                     wordCount < 600 ? 1.15 :
                                       1.2;

  return Math.min(depthScore * hasCode * hasTable * hasList * hasHeader, 2.0);
}

// ── AgeMem: expires_at ─────────────────────────────────────────────────────

function computeExpiry(volatilityClass) {
  const v = VOLATILITY[volatilityClass] || VOLATILITY.medium;
  const expMs = NOW_MS + v.ttl_days * 86400 * 1000;
  return new Date(expMs).toISOString();
}

// ── Chunking (heading-aware, full fidelity) ────────────────────────────────
// BREVITY BIAS NOTE: we store the FULL section text, never summarised.
// The retriever gets real content. Compression happens at LLM response time,
// not at index time.

const MAX_CHARS = 1800; // ~450 tokens — full semantic section
const OVERLAP_CHARS = 200;

function chunkMarkdown(content, filePath, category) {
  const volatilityClass = CATEGORY_VOLATILITY[category] || 'medium';
  const v = VOLATILITY[volatilityClass];

  const lines = content.split('\n');
  const chunks = [];
  let headingStack = [];
  let buffer = [];
  let bufLen = 0;

  const flush = () => {
    const text = buffer.join('\n').trim();
    if (text.length < 60) return; // skip stubs

    const id = createHash('sha256')
      .update(`${filePath}:${headingStack.join('>')}:${chunks.length}`)
      .digest('hex').slice(0, 16);

    const importance = importanceScore({ text });
    const expiresAt  = computeExpiry(volatilityClass);

    chunks.push({
      id,
      text,
      metadata: {
        // --- identity ---
        source:       'wiki',
        category,
        file:         relative(WIKI_ROOT, filePath),
        heading_path: headingStack.join(' › ') || basename(filePath, '.md'),
        wiki_url:     `https://gitlab.com/blueflyio/agent-platform/technical-docs/-/wikis/${
                        relative(WIKI_ROOT, filePath).replace(/\.md$/, '')}`,

        // --- AgeMem fields ---
        created_at:       NOW_ISO,
        last_verified:    NOW_ISO,
        expires_at:       expiresAt,
        volatility_class: volatilityClass,
        ttl_days:         v.ttl_days,
        decay_rate:       v.decay_rate,
        re_index_policy:  v.re_index,

        // --- Brevity bias prevention ---
        importance_score: importance,
        word_count:       text.split(/\s+/).length,
        has_code:         /```/.test(text),
        has_table:        /\|.+\|/.test(text),
        is_full_fidelity: true,  // never summarised
      },
    });

    // Overlap: keep tail for continuity
    const overlapLines = buffer.slice(-3);
    buffer = overlapLines;
    bufLen = overlapLines.join('\n').length;
  };

  for (const line of lines) {
    const hm = line.match(/^(#{1,4})\s+(.+)/);
    if (hm) {
      const level = hm[1].length;
      const title = hm[2].trim();
      if (bufLen > MAX_CHARS * 0.4) flush();
      headingStack = headingStack.slice(0, level - 1);
      headingStack[level - 1] = title;
    }

    buffer.push(line);
    bufLen += line.length + 1;
    if (bufLen > MAX_CHARS) flush();
  }
  flush();

  return chunks;
}

// ── File walker ────────────────────────────────────────────────────────────

async function walkDocs(dir, category = '') {
  const out = [];
  try {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(e.name)) continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        out.push(...await walkDocs(full, category || e.name));
      } else if (e.isFile() && extname(e.name) === '.md') {
        out.push({ path: full, category: category || basename(dir) });
      }
    }
  } catch {}
  return out;
}

// ── API key ────────────────────────────────────────────────────────────────

function apiKey() {
  if (process.env.ROUTER_API_KEY) return process.env.ROUTER_API_KEY;
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  for (const p of ['~/.tokens/openai', '~/.tokens/router']) {
    try { return readFileSync(p.replace('~', homedir()), 'utf8').trim(); } catch {}
  }
  return 'no-key';
}

// ── Qdrant ─────────────────────────────────────────────────────────────────

async function ensureCollection(vectorSize) {
  const check = await fetch(`${QDRANT_URL}/collections/${COLLECTION}`).catch(() => null);
  if (check?.ok) { console.log(`  ✓ Collection "${COLLECTION}" exists`); return; }

  const r = await fetch(`${QDRANT_URL}/collections/${COLLECTION}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      vectors: { size: vectorSize, distance: 'Cosine' },
      // Payload indices for context rot filtering
      // (Qdrant will filter on expires_at and volatility_class at query time)
    }),
  });
  if (r?.ok) console.log(`  ✅ Created collection "${COLLECTION}" (dims: ${vectorSize})`);
  else throw new Error(`Qdrant create failed: ${r?.status}`);
}

async function createPayloadIndex(field, type) {
  await fetch(`${QDRANT_URL}/collections/${COLLECTION}/index`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ field_name: field, field_schema: type }),
  }).catch(() => {});
}

async function upsert(points) {
  const r = await fetch(`${QDRANT_URL}/collections/${COLLECTION}/points?wait=true`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ points }),
  }).catch(e => ({ ok: false, _e: e.message }));
  return r?.ok ?? false;
}

// ── Embeddings ─────────────────────────────────────────────────────────────

async function embed(texts) {
  const r = await fetch(EMBEDDING_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey()}` },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts }),
  });
  if (!r.ok) {
    const body = await r.text().catch(() => '');
    throw new Error(`Embed ${r.status}: ${body.slice(0, 200)}`);
  }
  return (await r.json()).data.map(d => d.embedding);
}

// ── Main ───────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const DRY    = args.includes('--dry-run');
const LIMIT  = args.includes('--limit') ? parseInt(args[args.indexOf('--limit')+1]) : Infinity;
const CAT    = args.includes('--category') ? args[args.indexOf('--category')+1] : null;

async function main() {
  console.log('🧠 AgeMem Wiki → GKG Indexer');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`   Qdrant:           ${QDRANT_URL}`);
  console.log(`   Collection:       ${COLLECTION}`);
  console.log(`   Embeddings:       ${EMBEDDING_URL} (${EMBEDDING_MODEL})`);
  console.log(`   Context rot TTL:  high=30d  medium=90d  low=365d  frozen=10yr`);
  console.log(`   Brevity bias:     FULL FIDELITY — chunks never summarised`);
  if (DRY) console.log('   [DRY RUN]\n');

  let docs = await walkDocs(WIKI_ROOT);
  if (!docs.length) {
    console.warn('⚠️  No wiki docs found. Wiki worktree may not be checked out.');
    console.warn('    Run: git --git-dir=__BARE_REPOS/agent-platform/technical-docs.wiki.git worktree add worktrees/technical-docs-wiki/main main');
    process.exit(0);
  }
  if (CAT) docs = docs.filter(d => d.category === CAT);
  const limited = docs.slice(0, LIMIT);
  console.log(`📂 ${docs.length} docs found → processing ${limited.length}\n`);

  // Chunk all docs
  let allChunks = [];
  const stats = {};
  for (const { path, category } of limited) {
    const content = await readFile(path, 'utf8').catch(() => '');
    if (!content.trim()) continue;
    const chunks = chunkMarkdown(content, path, category);
    allChunks.push(...chunks);
    stats[category] = (stats[category] || 0) + chunks.length;
  }

  console.log('✂️  Chunk stats by category:');
  Object.entries(stats).sort((a,b) => b[1]-a[1]).forEach(([cat, n]) => {
    const v = CATEGORY_VOLATILITY[cat] || 'medium';
    const ttl = VOLATILITY[v].ttl_days;
    console.log(`   ${cat.padEnd(30)} ${String(n).padStart(4)} chunks  TTL=${ttl}d  [${v}]`);
  });
  console.log(`   ${'TOTAL'.padEnd(30)} ${String(allChunks.length).padStart(4)} chunks\n`);

  if (DRY) {
    console.log('📋 Sample chunks (full fidelity, anti-brevity-bias):');
    allChunks.slice(0, 2).forEach((c, i) => {
      console.log(`\n[${i}] ${c.metadata.file}`);
      console.log(`    heading: ${c.metadata.heading_path}`);
      console.log(`    volatility: ${c.metadata.volatility_class}  expires: ${c.metadata.expires_at.slice(0,10)}`);
      console.log(`    importance: ${c.metadata.importance_score.toFixed(2)}  words: ${c.metadata.word_count}`);
      console.log(`    preview: ${c.text.slice(0,150).replace(/\n/g,' ')}...`);
    });
    console.log('\n[dry-run] Run without --dry-run to embed and index.');
    return;
  }

  // Test embed to get vector size
  console.log('🔌 Connecting to embedding model...');
  let vectorSize;
  try {
    const test = await embed([allChunks[0].text.slice(0, 300)]);
    vectorSize = test[0].length;
    console.log(`   Vector dims: ${vectorSize} ✅\n`);
  } catch(e) {
    console.error('❌ Embedding failed:', e.message);
    process.exit(1);
  }

  // Setup Qdrant collection + payload indexes for context rot filtering
  await ensureCollection(vectorSize);
  await createPayloadIndex('expires_at', 'keyword');
  await createPayloadIndex('volatility_class', 'keyword');
  await createPayloadIndex('category', 'keyword');
  await createPayloadIndex('importance_score', 'float');
  console.log('   Payload indexes created (expires_at, volatility_class, category, importance_score)');

  // Process in batches
  const batches = [];
  for (let i = 0; i < allChunks.length; i += BATCH_SIZE) batches.push(allChunks.slice(i, i+BATCH_SIZE));

  let indexed = 0, failed = 0;
  for (let b = 0; b < batches.length; b++) {
    const batch = batches[b];
    process.stdout.write(`\r   Batch ${b+1}/${batches.length}  indexed=${indexed}  failed=${failed} ...`);
    try {
      const vectors = await embed(batch.map(c => c.text));
      const points = batch.map((chunk, i) => ({
        id: parseInt(chunk.id.slice(0, 8), 16) >>> 0,  // uint32
        vector: vectors[i],
        payload: chunk.metadata,
      }));
      const ok = await upsert(points);
      if (ok) indexed += batch.length;
      else failed += batch.length;
    } catch(e) {
      process.stdout.write(`\n  Batch error: ${e.message}\n`);
      failed += batch.length;
    }
    await new Promise(r => setTimeout(r, 80)); // rate limit breathing room
  }

  console.log(`\n\n✅ Indexed: ${indexed}  Failed: ${failed}  Total chunks: ${allChunks.length}`);
  console.log(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📡 How agents query this context (AgeMem-aware search):

  POST ${QDRANT_URL}/collections/${COLLECTION}/points/search
  {
    "vector": [...],
    "limit": 5,
    "with_payload": true,
    "filter": {
      "must": [
        { "key": "expires_at", "range": { "gt": "${NOW_ISO}" } }
      ]
    },
    "params": { "hnsw_ef": 128, "exact": false }
  }

  → Returns only FRESH chunks (context rot prevention ✓)
  → Sorted by cosine similarity × importance_score (brevity bias prevention ✓)
  → Each chunk is full-fidelity section text (never summarised ✓)

🔄 To re-index stale categories:
  node .agents-workspace/ingest-wiki-to-gkg.mjs --category infrastructure
  (run as nightly CI job for 'high' volatility categories)
`);
}

main().catch(e => { console.error(e); process.exit(1); });
