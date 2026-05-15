// src/index.ts
import { createRequire } from "module";
import { readFile } from "fs/promises";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { parse as parseYaml } from "yaml";
var require2 = createRequire(import.meta.url);
var Ajv = require2("ajv");
var addFormats = require2("ajv-formats");
var repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
var schemaCache = /* @__PURE__ */ new Map();
async function loadSchema(relativePath) {
  const cached = schemaCache.get(relativePath);
  if (cached) {
    return cached;
  }
  const raw = await readFile(join(repoRoot, relativePath), "utf8");
  const schema = JSON.parse(raw);
  schemaCache.set(relativePath, schema);
  return schema;
}
async function createAjvWithOssaRefs() {
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  const refPaths = [
    "spec/v0.5/extensions/emotion.schema.json",
    "spec/v0.5/extensions/cognition/cognition.schema.json",
    "spec/v0.5/extensions/governance/governance.schema.json",
    "spec/v0.5/extensions/identity/identity.schema.json",
    "spec/v0.5/extensions/mcp/mcp.schema.json",
    "spec/v0.5/extensions/a2a/a2a.schema.json"
  ];
  for (const p of refPaths) {
    try {
      const schema = await loadSchema(p);
      ajv.addSchema(schema);
    } catch {
    }
  }
  return ajv;
}
function formatErrors(errors) {
  if (!errors) {
    return [];
  }
  return errors.map((e) => ({
    path: e.instancePath || "/",
    message: e.message ?? "validation error"
  }));
}
async function validateAgentDocument(doc) {
  const schema = await loadSchema("spec/v0.5/agent.schema.json");
  const ajv = await createAjvWithOssaRefs();
  const validate = ajv.compile(schema);
  const valid = validate(doc) === true;
  return { valid, errors: formatErrors(validate.errors) };
}
async function validateWorkflowDocument(doc) {
  const schema = await loadSchema("spec/v0.5/workflow.schema.json");
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  const valid = validate(doc) === true;
  return { valid, errors: formatErrors(validate.errors) };
}
async function validateManifestFile(filePath) {
  const raw = await readFile(filePath, "utf8");
  const doc = parseYaml(raw);
  const kind = doc.kind;
  if (kind === "Workflow") {
    return validateWorkflowDocument(doc);
  }
  return validateAgentDocument(doc);
}
export {
  validateAgentDocument,
  validateManifestFile,
  validateWorkflowDocument
};
