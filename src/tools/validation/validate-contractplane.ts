#!/usr/bin/env npx tsx

import { existsSync, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020, {
  type ErrorObject,
  type ValidateFunction,
} from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse as parseYaml } from 'yaml';

const currentFilePath = fileURLToPath(import.meta.url);
const currentDir = dirname(currentFilePath);

const REPO_ROOT_CANDIDATES = [
  resolve(currentDir, '../../../'),
  resolve(currentDir, '../../../../'),
];

const DEFAULT_REPO_ROOT =
  REPO_ROOT_CANDIDATES.find((candidate) =>
    existsSync(resolve(candidate, 'contractplane'))
  ) || REPO_ROOT_CANDIDATES[0];

const CONTRACTPLANE_PATHS = {
  providerRegistry: 'contractplane/providers/providers.yaml',
  compatibilityMatrix: 'contractplane/compatibility/matrix.yaml',
  workflowMap: 'contractplane/trace/mappings/workflow-events.yaml',
  releaseGate: 'contractplane/policy/release-gates/trace-coverage.yaml',
  providerRegistrySchema: 'contractplane/schemas/provider-registry.schema.json',
  compatibilityMatrixSchema:
    'contractplane/schemas/compatibility-matrix.schema.json',
  workflowEventMapSchema:
    'contractplane/schemas/workflow-event-map.schema.json',
  releaseGateSchema: 'contractplane/schemas/release-gate.schema.json',
  traceContextSchema: 'contractplane/trace/envelope/trace-context.schema.json',
  traceEventSchema: 'contractplane/trace/envelope/trace-event.schema.json',
} as const;

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface DocumentValidationResult {
  name: string;
  file: string;
  valid: boolean;
  errors: ValidationIssue[];
}

export interface ContractplaneValidationSummary {
  valid: boolean;
  repoRoot: string;
  results: DocumentValidationResult[];
  errors: ValidationIssue[];
}

interface ProviderRegistryDocument {
  providers: Array<{
    id: string;
    dependencies: string[];
    interfaces: Array<{ path?: string; url?: string }>;
  }>;
}

interface CompatibilityMatrixDocument {
  profiles: Array<{
    id: string;
    requiredProviders: string[];
    requiredPolicies: string[];
    requiredWorkflows: string[];
  }>;
}

interface WorkflowEventMapDocument {
  workflows: Array<{
    id: string;
    provider: string;
    interfaces: string[];
    emits: { required: string[]; optional: string[] };
  }>;
}

interface ReleaseGateDocument {
  spec: {
    appliesTo: { profiles: string[] };
    requires: {
      acceptedEnvelopeSchema: string;
      acceptedContextSchema: string;
      workflows: Array<{ workflowId: string; requiredEvents: string[] }>;
    };
    exceptions: { authority: string };
  };
}

function readJson(filePath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(filePath, 'utf8')) as Record<string, unknown>;
}

function readYaml<T>(filePath: string): T {
  return parseYaml(readFileSync(filePath, 'utf8')) as T;
}

function buildAjv(repoRoot: string): {
  ajv: Ajv2020;
  traceEventSchema: Record<string, unknown>;
} {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: false,
    validateFormats: true,
  });
  addFormats(ajv);

  const schemas = [
    CONTRACTPLANE_PATHS.providerRegistrySchema,
    CONTRACTPLANE_PATHS.compatibilityMatrixSchema,
    CONTRACTPLANE_PATHS.workflowEventMapSchema,
    CONTRACTPLANE_PATHS.releaseGateSchema,
    CONTRACTPLANE_PATHS.traceContextSchema,
    CONTRACTPLANE_PATHS.traceEventSchema,
  ].map((relativePath) => readJson(resolve(repoRoot, relativePath)));

  for (const schema of schemas) {
    ajv.addSchema(schema);
  }

  return {
    ajv,
    traceEventSchema: schemas[schemas.length - 1],
  };
}

function toIssues(errors: ErrorObject[] | null | undefined): ValidationIssue[] {
  return (errors || []).map((error) => ({
    path: error.instancePath || '/',
    message: error.message || 'validation error',
  }));
}

function validateDocument(
  name: string,
  file: string,
  validate: ValidateFunction,
  document: unknown
): DocumentValidationResult {
  const valid = Boolean(validate(document));
  return {
    name,
    file,
    valid,
    errors: valid ? [] : toIssues(validate.errors),
  };
}

async function pathExists(
  repoRoot: string,
  targetPath: string
): Promise<boolean> {
  const resolvedPath = isAbsolute(targetPath)
    ? targetPath
    : resolve(repoRoot, targetPath);

  try {
    await stat(resolvedPath);
    return true;
  } catch {
    return false;
  }
}

function collectEventTypes(
  traceEventSchema: Record<string, unknown>
): Set<string> {
  const defs = traceEventSchema.$defs as Record<string, unknown> | undefined;
  const eventType = defs?.eventType as { enum?: unknown[] } | undefined;
  return new Set(
    (eventType?.enum || []).filter(
      (value): value is string => typeof value === 'string'
    )
  );
}

async function crossValidate(
  repoRoot: string,
  providerRegistry: ProviderRegistryDocument,
  compatibilityMatrix: CompatibilityMatrixDocument,
  workflowEventMap: WorkflowEventMapDocument,
  releaseGate: ReleaseGateDocument,
  traceEventSchema: Record<string, unknown>
): Promise<ValidationIssue[]> {
  const issues: ValidationIssue[] = [];
  const providerIds = new Set(
    providerRegistry.providers.map((provider) => provider.id)
  );
  const workflowIds = new Set(
    workflowEventMap.workflows.map((workflow) => workflow.id)
  );
  const eventTypes = collectEventTypes(traceEventSchema);

  for (const provider of providerRegistry.providers) {
    for (const contractInterface of provider.interfaces) {
      if (contractInterface.path) {
        const exists = await pathExists(repoRoot, contractInterface.path);
        if (!exists) {
          issues.push({
            path: `providers.${provider.id}.interfaces`,
            message: `Referenced path does not exist: ${contractInterface.path}`,
          });
        }
      }
    }

    for (const dependency of provider.dependencies) {
      if (!providerIds.has(dependency)) {
        issues.push({
          path: `providers.${provider.id}.dependencies`,
          message: `Unknown provider dependency referenced by provider registry: ${dependency}`,
        });
      }
    }
  }

  for (const profile of compatibilityMatrix.profiles) {
    for (const providerId of profile.requiredProviders) {
      if (!providerIds.has(providerId)) {
        issues.push({
          path: `profiles.${profile.id}.requiredProviders`,
          message: `Unknown provider referenced by compatibility profile: ${providerId}`,
        });
      }
    }

    for (const policyPath of profile.requiredPolicies) {
      if (!(await pathExists(repoRoot, policyPath))) {
        issues.push({
          path: `profiles.${profile.id}.requiredPolicies`,
          message: `Referenced policy file does not exist: ${policyPath}`,
        });
      }
    }

    for (const workflowId of profile.requiredWorkflows) {
      if (!workflowIds.has(workflowId)) {
        issues.push({
          path: `profiles.${profile.id}.requiredWorkflows`,
          message: `Unknown workflow referenced by compatibility profile: ${workflowId}`,
        });
      }
    }
  }

  for (const workflow of workflowEventMap.workflows) {
    if (!providerIds.has(workflow.provider)) {
      issues.push({
        path: `workflows.${workflow.id}.provider`,
        message: `Unknown provider referenced by workflow: ${workflow.provider}`,
      });
    }

    for (const interfacePath of workflow.interfaces) {
      if (!(await pathExists(repoRoot, interfacePath))) {
        issues.push({
          path: `workflows.${workflow.id}.interfaces`,
          message: `Referenced workflow interface path does not exist: ${interfacePath}`,
        });
      }
    }

    for (const eventType of [
      ...workflow.emits.required,
      ...workflow.emits.optional,
    ]) {
      if (!eventTypes.has(eventType)) {
        issues.push({
          path: `workflows.${workflow.id}.emits`,
          message: `Unknown trace event type referenced by workflow: ${eventType}`,
        });
      }
    }
  }

  for (const profileId of releaseGate.spec.appliesTo.profiles) {
    const profileExists = compatibilityMatrix.profiles.some(
      (profile) => profile.id === profileId
    );
    if (!profileExists) {
      issues.push({
        path: 'releaseGate.spec.appliesTo.profiles',
        message: `Unknown compatibility profile referenced by release gate: ${profileId}`,
      });
    }
  }

  if (
    !(await pathExists(
      repoRoot,
      releaseGate.spec.requires.acceptedEnvelopeSchema
    ))
  ) {
    issues.push({
      path: 'releaseGate.spec.requires.acceptedEnvelopeSchema',
      message: `Accepted envelope schema does not exist: ${releaseGate.spec.requires.acceptedEnvelopeSchema}`,
    });
  }

  if (
    !(await pathExists(
      repoRoot,
      releaseGate.spec.requires.acceptedContextSchema
    ))
  ) {
    issues.push({
      path: 'releaseGate.spec.requires.acceptedContextSchema',
      message: `Accepted context schema does not exist: ${releaseGate.spec.requires.acceptedContextSchema}`,
    });
  }

  if (!providerIds.has(releaseGate.spec.exceptions.authority)) {
    issues.push({
      path: 'releaseGate.spec.exceptions.authority',
      message: `Unknown exception authority provider: ${releaseGate.spec.exceptions.authority}`,
    });
  }

  for (const workflowRequirement of releaseGate.spec.requires.workflows) {
    if (!workflowIds.has(workflowRequirement.workflowId)) {
      issues.push({
        path: 'releaseGate.spec.requires.workflows',
        message: `Unknown workflow referenced by release gate: ${workflowRequirement.workflowId}`,
      });
      continue;
    }

    for (const eventType of workflowRequirement.requiredEvents) {
      if (!eventTypes.has(eventType)) {
        issues.push({
          path: 'releaseGate.spec.requires.workflows',
          message: `Unknown trace event type referenced by release gate: ${eventType}`,
        });
      }
    }
  }

  return issues;
}

export async function validateContractplaneArtifacts(
  repoRoot: string = DEFAULT_REPO_ROOT
): Promise<ContractplaneValidationSummary> {
  const root = resolve(repoRoot);
  const { ajv, traceEventSchema } = buildAjv(root);

  const providerRegistry = readYaml<ProviderRegistryDocument>(
    resolve(root, CONTRACTPLANE_PATHS.providerRegistry)
  );
  const compatibilityMatrix = readYaml<CompatibilityMatrixDocument>(
    resolve(root, CONTRACTPLANE_PATHS.compatibilityMatrix)
  );
  const workflowEventMap = readYaml<WorkflowEventMapDocument>(
    resolve(root, CONTRACTPLANE_PATHS.workflowMap)
  );
  const releaseGate = readYaml<ReleaseGateDocument>(
    resolve(root, CONTRACTPLANE_PATHS.releaseGate)
  );

  const providerRegistryResult = validateDocument(
    'provider-registry',
    CONTRACTPLANE_PATHS.providerRegistry,
    ajv.getSchema('contractplane/schemas/provider-registry.schema.json')!,
    providerRegistry
  );
  const compatibilityMatrixResult = validateDocument(
    'compatibility-matrix',
    CONTRACTPLANE_PATHS.compatibilityMatrix,
    ajv.getSchema('contractplane/schemas/compatibility-matrix.schema.json')!,
    compatibilityMatrix
  );
  const workflowMapResult = validateDocument(
    'workflow-event-map',
    CONTRACTPLANE_PATHS.workflowMap,
    ajv.getSchema('contractplane/schemas/workflow-event-map.schema.json')!,
    workflowEventMap
  );
  const releaseGateResult = validateDocument(
    'release-gate',
    CONTRACTPLANE_PATHS.releaseGate,
    ajv.getSchema('contractplane/schemas/release-gate.schema.json')!,
    releaseGate
  );

  const results = [
    providerRegistryResult,
    compatibilityMatrixResult,
    workflowMapResult,
    releaseGateResult,
  ];

  const structuralErrors = results.flatMap((result) => result.errors);
  const crossValidationErrors = structuralErrors.length
    ? []
    : await crossValidate(
        root,
        providerRegistry,
        compatibilityMatrix,
        workflowEventMap,
        releaseGate,
        traceEventSchema
      );

  return {
    valid: structuralErrors.length === 0 && crossValidationErrors.length === 0,
    repoRoot: root,
    results,
    errors: [...structuralErrors, ...crossValidationErrors],
  };
}

function formatText(summary: ContractplaneValidationSummary): string {
  const lines = ['ContractPlane validation'];

  for (const result of summary.results) {
    lines.push(
      `${result.valid ? 'OK' : 'FAIL'} ${result.name} (${result.file})`
    );
    for (const error of result.errors) {
      lines.push(`  - ${error.path}: ${error.message}`);
    }
  }

  for (const error of summary.errors.slice(
    summary.results.flatMap((r) => r.errors).length
  )) {
    lines.push(`CROSS ${error.path}: ${error.message}`);
  }

  lines.push(
    summary.valid
      ? 'All ContractPlane artifacts valid.'
      : 'ContractPlane validation failed.'
  );
  return lines.join('\n');
}

export async function runCli(args: string[]): Promise<number> {
  const json = args.includes('--json');
  const rootIndex = args.indexOf('--root');
  const repoRoot =
    rootIndex >= 0 && args[rootIndex + 1]
      ? args[rootIndex + 1]
      : DEFAULT_REPO_ROOT;

  const summary = await validateContractplaneArtifacts(repoRoot);

  if (json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(formatText(summary));
  }

  return summary.valid ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === currentFilePath) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`ContractPlane validation error: ${message}`);
      process.exitCode = 2;
    });
}
