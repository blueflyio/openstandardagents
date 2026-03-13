import {
  applyBuilderTemplate,
  generateManifestFromBuilderState,
  getBuilderStepDefinitions,
  getBuilderTemplates,
  getDefaultBuilderState,
  scoreManifest,
  serializeManifest,
  validateManifest,
} from '../../src/builder/index.js';

describe('builder export', () => {
  it('returns quick builder steps and templates', () => {
    expect(getBuilderStepDefinitions('quick')).toHaveLength(6);
    expect(getBuilderTemplates().map((template) => template.id)).toEqual(
      expect.arrayContaining(['minimal', 'full', 'enterprise']),
    );
  });

  it('applies template defaults without clobbering identity fields', () => {
    const initial = {
      ...getDefaultBuilderState(),
      name: 'drupal-builder',
      namespace: 'marketplace',
      version: '1.2.3',
      description: 'Builds Drupal experiences',
    };

    const next = applyBuilderTemplate(initial, 'enterprise');

    expect(next.template).toBe('enterprise');
    expect(next.name).toBe('drupal-builder');
    expect(next.namespace).toBe('marketplace');
    expect(next.version).toBe('1.2.3');
    expect(next.description).toBe('Builds Drupal experiences');
    expect(next.llmModel).toBe('claude-opus-4-0-20250514');
  });

  it('generates, serializes, validates, and scores a manifest', () => {
    const state = {
      ...getDefaultBuilderState('enterprise'),
      name: 'drupal-builder',
      description: 'Builds Drupal experiences and manages deployments safely.',
    };

    const manifest = generateManifestFromBuilderState(state);
    const yaml = serializeManifest(manifest);
    const validation = validateManifest(manifest);
    const score = scoreManifest(yaml);

    expect(manifest.metadata?.name).toBe('drupal-builder');
    expect(yaml).toContain('apiVersion: ossa/v0.4');
    expect(validation.valid).toBe(true);
    expect(score.score).toBeGreaterThan(0);
    expect(score.max).toBe(100);
  });
});
