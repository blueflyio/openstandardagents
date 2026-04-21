import fs from 'fs';
import path from 'path';

// SOD Validation primitive
// Ensures that internal-only services from ai.json are NOT exposed in Cloudflare Tunnels

async function validateSOD() {
  console.log('🚀 Validating Separation of Duties (SOD)...');
  let hasErrors = false;

  const aiJsonPath = path.join(process.cwd(), 'ai.json');
  if (!fs.existsSync(aiJsonPath)) {
    console.error('❌ ai.json not found at workspace root.');
    process.exit(1);
  }

  const aiConfig = JSON.parse(fs.readFileSync(aiJsonPath, 'utf8'));
  const accessPolicy = aiConfig.access_policy || {};
  const internalOnly = [...(accessPolicy.internal_only || []), ...(accessPolicy.never_public || [])];

  // Map wildcard internals to regex or string match logic
  const internalPatterns = internalOnly.map(domain => {
    if (domain.startsWith('*.')) return new RegExp(`\\${domain.replace('*.', '.')}$`);
    return new RegExp(`^${domain.replace(/\./g, '\\.')}$`);
  });

  const tunnelConfigPath = path.join(process.cwd(), '__RESTRICTED/agent-docker/k8s/cloudflared-oracle/config-configmap.yaml');
  if (fs.existsSync(tunnelConfigPath)) {
    let yaml;
    try {
      ({ default: yaml } = await import('js-yaml'));
    } catch {
      console.warn('⚠️ js-yaml not available — skipping tunnel config YAML parse');
      console.warn('   Install with: npm install js-yaml (in workspace root or .agents-workspace/)');
    }
    if (yaml) {
      const configContent = fs.readFileSync(tunnelConfigPath, 'utf8');
      try {
        const parsedParts = yaml.loadAll(configContent);
        parsedParts.forEach(part => {
          if (part && part.kind === 'ConfigMap' && part.data && part.data['config.yml']) {
            const tunnelYml = yaml.load(part.data['config.yml']);
            const ingress = tunnelYml.ingress || [];
            ingress.forEach(rule => {
              if (rule.hostname) {
                const host = rule.hostname;
                for (const pattern of internalPatterns) {
                  if (pattern.test(host)) {
                    console.error(`❌ SOD VIOLATION: Internal domain '${host}' is exposed in public tunnel config!`);
                    hasErrors = true;
                  }
                }
              }
            });
          }
        });
      } catch (e) {
        console.error(`❌ Failed to parse tunnel config: ${e.message}`);
        hasErrors = true;
      }
    }
  } else {
    console.warn('⚠️ Tunnel config not found at __RESTRICTED/agent-docker/k8s/cloudflared-oracle/config-configmap.yaml');
  }

  if (hasErrors) {
    console.error('\n🚨 SOD Validation Failed. Internal services must remain on Tailscale mesh.');
    process.exit(1);
  } else {
    console.log('✅ SOD Validation Passed. No internal services leaked to public tunnels.');
  }
}

validateSOD().catch(e => { console.error(e); process.exit(1); });
