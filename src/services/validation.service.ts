/**
 * Validation Service (AJV-based)
 *
 * @deprecated Use ValidationZodService instead. This service is retained for
 * backward compatibility but all DI bindings resolve to ValidationZodService.
 * AJV-based validation will be removed in a future major version.
 *
 * Validates OSSA agent manifests against JSON schemas using AJV.
 */

import Ajv, { ErrorObject } from 'ajv';
import addFormats from 'ajv-formats';
import { inject, injectable } from 'inversify';
import { SchemaRepository } from '../repositories/schema.repository.js';
import type {
  IValidationService,
  OssaAgent,
  SchemaVersion,
  ValidationResult,
} from '../types/index.js';
import { validateOpenApiExtensionsDocument } from './openapi-extensions-validation.js';
import { CursorValidator } from './validators/cursor.validator.js';
import { OpenAIValidator } from './validators/openai.validator.js';
import { CrewAIValidator } from './validators/crewai.validator.js';
import { LangChainValidator } from './validators/langchain.validator.js';
import { AnthropicValidator } from './validators/anthropic.validator.js';
import { LangflowValidator } from './validators/langflow.validator.js';
import { AutoGenValidator } from './validators/autogen.validator.js';
import { VercelAIValidator } from './validators/vercel-ai.validator.js';
import { LlamaIndexValidator } from './validators/llamaindex.validator.js';
import { LangGraphValidator } from './validators/langgraph.validator.js';
import { MessagingValidator } from './validators/messaging.validator.js';
import { KagentValidator } from './validators/kagent.validator.js';

@injectable()
export class ValidationService implements IValidationService {
  private ajv: Ajv;
  private platformValidators: Map<
    string,
    { validate: (manifest: OssaAgent) => ValidationResult }
  >;

  constructor(
    @inject(SchemaRepository) private schemaRepository: SchemaRepository
  ) {
    this.ajv = new Ajv({
      allErrors: true,
      strict: false, // Allow custom x- keywords in v0.2.4+ schemas
      validateFormats: true,
    });
    addFormats(this.ajv);

    // Initialize platform validators
    this.platformValidators = new Map();
    this.platformValidators.set('cursor', new CursorValidator());
    this.platformValidators.set('openai_agents', new OpenAIValidator());
    this.platformValidators.set('crewai', new CrewAIValidator());
    this.platformValidators.set('langchain', new LangChainValidator());
    this.platformValidators.set('anthropic', new AnthropicValidator());
    this.platformValidators.set('langflow', new LangflowValidator());
    this.platformValidators.set('autogen', new AutoGenValidator());
    this.platformValidators.set('vercel_ai', new VercelAIValidator());
    this.platformValidators.set('llamaindex', new LlamaIndexValidator());
    this.platformValidators.set('langgraph', new LangGraphValidator());
    this.platformValidators.set('kagent', new KagentValidator());
  }

  /**
   * Validate OSSA agent manifest
   * @param manifest - Manifest object to validate
   * @param version - OSSA version (e.g., '0.2.3', '0.2.2', '0.1.9')
   * @returns Validation result with errors and warnings
   */
  async validate(
    manifest: unknown,
    version?: SchemaVersion
  ): Promise<ValidationResult> {
    // Use dynamic version detection if not provided
    if (!version) {
      // Try to extract version from manifest's apiVersion field
      if (
        manifest &&
        typeof manifest === 'object' &&
        'apiVersion' in manifest
      ) {
        const apiVersion = (manifest as { apiVersion: string }).apiVersion;
        const match = apiVersion?.match(/^ossa\/v(.+)$/);
        if (match) {
          version = match[1];
        }
      }
      // Fall back to current version if extraction failed
      if (!version) {
        version = this.schemaRepository.getCurrentVersion();
      }
    }
    try {
      // 1. Load schema for version
      const schema = await this.schemaRepository.getSchema(version);

      // 2. Compile validator
      const validator = this.ajv.compile(schema);

      // 3. Validate against schema
      const valid = validator(manifest);

      // 4. Generate warnings (best practices)
      const warnings = this.generateWarnings(manifest);

      // 5. Validate messaging extension (v0.3.0+)
      const messagingErrors: ErrorObject[] = [];
      if (
        manifest &&
        typeof manifest === 'object' &&
        'apiVersion' in manifest &&
        'spec' in manifest
      ) {
        const apiVersion = (manifest as { apiVersion: string }).apiVersion;
        const spec = (manifest as { spec?: Record<string, unknown> }).spec;
        if (spec && typeof spec === 'object' && 'messaging' in spec) {
          const messagingValidator = new MessagingValidator();
          const messagingValidationErrors =
            messagingValidator.validateMessagingExtension(
              spec.messaging as Record<string, unknown>,
              apiVersion
            );
          // Convert ValidationError[] to ErrorObject[]
          messagingErrors.push(
            ...messagingValidationErrors.map((err) => ({
              instancePath: err.path,
              schemaPath: err.path,
              keyword: 'messaging',
              params: {},
              message: err.message,
            }))
          );
        }
      }

      // 5b. Validate separation of duties (role must not be in conflicts_with)
      const sodErrors: ErrorObject[] = [];
      if (manifest && typeof manifest === 'object' && 'spec' in manifest) {
        const spec = (manifest as { spec?: Record<string, unknown> }).spec as
          | { separation?: { role?: string; conflicts_with?: string[] } }
          | undefined;
        const separation = spec?.separation;
        if (
          separation?.role &&
          Array.isArray(separation.conflicts_with) &&
          separation.conflicts_with.includes(separation.role)
        ) {
          sodErrors.push({
            instancePath: '/spec/separation',
            schemaPath: '/spec/separation',
            keyword: 'separationOfDuties',
            params: {},
            message: `role "${separation.role}" cannot be in conflicts_with`,
          });
        }
      }

      // 6. Run platform-specific validators
      const platformResults = this.validatePlatformExtensions(
        manifest as OssaAgent
      );
      const allErrors = [
        ...(valid
          ? []
          : (validator.errors || []).map((err) => ({
              instancePath: err.instancePath || err.schemaPath || '',
              schemaPath: err.schemaPath || '',
              keyword: err.keyword || 'validation',
              params: err.params || {},
              message: err.message || 'Validation error',
            }))),
        ...messagingErrors,
        ...sodErrors,
        ...platformResults.errors,
      ];
      const allWarnings = [...warnings, ...platformResults.warnings];

      // 7. Return structured result
      return {
        valid:
          valid &&
          platformResults.valid &&
          messagingErrors.length === 0 &&
          sodErrors.length === 0,
        errors: allErrors,
        warnings: allWarnings,
        manifest:
          valid && platformResults.valid ? (manifest as OssaAgent) : undefined,
      };
    } catch (error) {
      // Handle validation errors
      return {
        valid: false,
        errors: [
          {
            instancePath: '',
            schemaPath: '',
            keyword: 'error',
            params: {},
            message:
              error instanceof Error
                ? error.message
                : 'Unknown validation error',
          } as ErrorObject,
        ],
        warnings: [],
      };
    }
  }

  /**
   * Generate warnings for best practices
   * @param manifest - Manifest object to check
   * @returns Array of warning messages
   */
  private generateWarnings(manifest: unknown): string[] {
    const warnings: string[] = [];

    if (!manifest || typeof manifest !== 'object') {
      return warnings;
    }

    const m = manifest as OssaAgent;
    const spec = m.spec || m.agent;
    const metadata =
      (m as Record<string, unknown>).metadata ||
      (m.agent as Record<string, unknown> | undefined)?.metadata;

    if (!spec) {
      return warnings;
    }

    // Check for description
    const metadataRecord = metadata as Record<string, unknown> | undefined;
    if (
      !metadataRecord?.description ||
      (typeof metadataRecord.description === 'string' &&
        metadataRecord.description.trim().length === 0)
    ) {
      warnings.push(
        'Best practice: Add agent description for better documentation'
      );
    }

    // Check for LLM configuration
    if (!spec.llm && !m.agent?.llm) {
      warnings.push(
        'Best practice: Specify LLM configuration (provider, model, temperature)'
      );
    }

    // Check for tools/capabilities
    if (
      (!spec.tools || spec.tools.length === 0) &&
      (!m.agent?.tools || m.agent.tools.length === 0)
    ) {
      warnings.push(
        'Best practice: Define tools/capabilities for the agent to use'
      );
    }

    // Check for observability
    const extensions = m.extensions;
    const specRecord = spec as Record<string, unknown>;
    const agentRecord = m.agent as Record<string, unknown> | undefined;
    if (extensions && !specRecord.observability && !agentRecord?.monitoring) {
      warnings.push(
        'Best practice: Configure observability (tracing, metrics, logging)'
      );
    }

    // Check for autonomy configuration
    if (!specRecord.autonomy && !agentRecord?.autonomy) {
      warnings.push(
        'Best practice: Define autonomy level and approval requirements'
      );
    }

    // Check for constraints
    if (!specRecord.constraints && !agentRecord?.constraints) {
      warnings.push(
        'Best practice: Set cost and performance constraints for production use'
      );
    }

    return warnings;
  }

  /**
   * Validate platform-specific extensions
   * @param manifest - Manifest object to validate
   * @returns Combined validation result from all platform validators
   */
  private validatePlatformExtensions(manifest: OssaAgent): ValidationResult {
    const errors: ErrorObject[] = [];
    const warnings: string[] = [];
    let allValid = true;

    if (!manifest.extensions || typeof manifest.extensions !== 'object') {
      return { valid: true, errors: [], warnings: [] };
    }

    // Run each platform validator
    for (const [platform, validator] of this.platformValidators.entries()) {
      if (manifest.extensions[platform]) {
        const result = validator.validate(manifest);
        if (!result.valid) {
          allValid = false;
        }
        errors.push(...result.errors);
        warnings.push(...result.warnings);
      }
    }

    return {
      valid: allValid,
      errors,
      warnings,
    };
  }

  /**
   * Validate multiple manifests
   * @param manifests - Array of manifests to validate
   * @param version - Schema version
   * @returns Array of validation results
   */
  async validateMany(
    manifests: unknown[],
    version?: SchemaVersion
  ): Promise<ValidationResult[]> {
    // If version is provided, use it for all manifests
    // Otherwise, let each manifest's validation auto-detect from its apiVersion field
    return Promise.all(
      manifests.map((manifest) => this.validate(manifest, version))
    );
  }

  /**
   * Validate OpenAPI spec with OSSA extensions
   * @param openapiSpec - OpenAPI specification object
   * @returns Validation result with errors and warnings for extensions
   */
  async validateOpenAPIExtensions(
    openapiSpec: unknown
  ): Promise<ValidationResult> {
    try {
      const result = validateOpenApiExtensionsDocument(openapiSpec);

      return {
        valid: result.valid,
        errors: result.errors,
        warnings: result.warnings.map(
          (warning) => `${warning.path}: ${warning.message}`
        ),
        manifest: undefined,
      };
    } catch (error) {
      return {
        valid: false,
        errors: [
          {
            instancePath: '',
            schemaPath: '',
            keyword: 'error',
            params: {},
            message:
              error instanceof Error
                ? error.message
                : 'Unknown validation error',
          } as ErrorObject,
        ],
        warnings: [],
      };
    }
  }
}
