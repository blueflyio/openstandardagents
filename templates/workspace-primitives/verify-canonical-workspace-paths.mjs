#!/usr/bin/env node
/**
 * Verifies paths declared in hub ai.json (context_hub.canonical_workspace_paths)
 * and that MCP launcher shells exist under .agents-workspace/mcp/.
 *
 * Hub root: OSSA_HUB_ROOT, BLUEFLYIO_ROOT, or process.cwd().
 * Copied into .agents-workspace/ by `ossa workspace init --with-primitives`.
 */
import { existsSync, readFileSync, readdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const mcpDir = join(__dirname, "mcp");
const hubRoot =
  process.env.OSSA_HUB_ROOT ||
  process.env.BLUEFLYIO_ROOT ||
  process.cwd();

const aiCandidates = [
  join(hubRoot, ".agents", "platform-context", "ai.json"),
  join(hubRoot, ".agents", "context", "ai.json"),
  join(hubRoot, ".agents", "ai.json"),
  join(hubRoot, "ai.json"),
];

let aiPath = null;
for (const p of aiCandidates) {
  if (existsSync(p)) {
    aiPath = p;
    break;
  }
}

if (!aiPath) {
  console.error(
    "verify: no ai.json under .agents/ (platform-context or root) or hub root (set OSSA_HUB_ROOT or BLUEFLYIO_ROOT if needed)",
  );
  process.exit(1);
}

const ai = JSON.parse(readFileSync(aiPath, "utf8"));
const paths = ai.context_hub?.canonical_workspace_paths;
if (!paths || typeof paths !== "object") {
  console.error(
    "verify: missing ai.json context_hub.canonical_workspace_paths",
  );
  process.exit(1);
}

let errors = 0;
for (const [key, rel] of Object.entries(paths)) {
  if (key.startsWith("_")) continue;
  if (typeof rel !== "string") continue;
  if (key === "mcp_launch_scripts_glob") {
    if (!existsSync(mcpDir)) {
      console.error(`verify: missing MCP launcher directory ${mcpDir} (${key})`);
      errors++;
      continue;
    }
    const hasSh = readdirSync(mcpDir).some((f) => f.endsWith(".sh"));
    if (!hasSh) {
      console.error(`verify: no .sh launchers in ${mcpDir} (${key})`);
      errors++;
    }
    continue;
  }
  const full = join(hubRoot, rel);
  if (!existsSync(full)) {
    console.error(`verify: missing ${key} -> ${rel} (resolved ${full})`);
    errors++;
  }
}

if (errors > 0) {
  process.exit(1);
}
console.log(
  `verify-canonical-workspace-paths: OK (hub=${hubRoot}, ai=${aiPath})`,
);
