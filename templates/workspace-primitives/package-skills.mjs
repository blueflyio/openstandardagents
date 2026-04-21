
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const MARKETPLACE_DIR = path.resolve("worktrees/ai-marketplace");
const SKILLS_DIR = path.join(MARKETPLACE_DIR, "skills");
const DIST_DIR = path.join(MARKETPLACE_DIR, "dist/skills");

if (!fs.existsSync(SKILLS_DIR)) {
  console.error(`Skills directory not found at ${SKILLS_DIR}`);
  process.exit(1);
}

fs.mkdirSync(DIST_DIR, { recursive: true });

const skills = fs.readdirSync(SKILLS_DIR).filter(f => fs.statSync(path.join(SKILLS_DIR, f)).isDirectory() && !f.startsWith("."));

for (const skill of skills) {
  const skillDir = path.join(SKILLS_DIR, skill);
  const zipFile = path.join(DIST_DIR, `${skill}.skill`);
  console.log(`Packaging ${skill} -> ${zipFile}`);
  try {
     execSync(`zip -r "${zipFile}" .`, { cwd: skillDir });
  } catch (err) {
     console.error(`Failed to package ${skill}: ${err.message}`);
  }
}
console.log("All skills packaged successfully.");

