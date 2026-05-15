#!/usr/bin/env node

// src/cli.ts
import { Command } from "commander";
import { loadWellKnownFromRepo } from "@bluefly/ossa-discovery";
import { resolveDid } from "@bluefly/ossa-identity";
import { validateManifestFile } from "@bluefly/ossa-validator";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
var repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
var program = new Command();
program.name("ossa").description("OSSA v0.5 standards CLI").version("0.5.2");
program.command("validate").argument("<manifest>", "Path to .ossa.yaml manifest").description("Validate manifest against spec/v0.5 schemas").action(async (manifest) => {
  const result = await validateManifestFile(manifest);
  if (!result.valid) {
    for (const err of result.errors) {
      process.stderr.write(`${err.path}: ${err.message}
`);
    }
    process.exit(1);
  }
  process.stdout.write("valid\n");
});
program.command("validate-spec").description("Print well-known OSSA spec pointers from this repo").action(async () => {
  const doc = await loadWellKnownFromRepo(repoRoot);
  process.stdout.write(`${JSON.stringify(doc, null, 2)}
`);
});
program.command("resolve-did").argument("<did>", "did:web:... identifier").description("Resolve a DID document").action(async (did) => {
  const doc = await resolveDid(did);
  process.stdout.write(`${JSON.stringify(doc, null, 2)}
`);
});
program.parseAsync(process.argv).catch((err) => {
  process.stderr.write(`${String(err)}
`);
  process.exit(1);
});
