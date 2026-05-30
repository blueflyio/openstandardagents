const fs = require('fs');
const file = './src/cli/commands/wizard.command.ts';
let code = fs.readFileSync(file, 'utf8');

// Replace options
code = code.replace(
  /\.option\('-o, --output <path>', 'Output file path', 'agent\.ossa\.yaml'\)/,
  `.option('-o, --out <path>', 'Output directory or file path')
  .option('-n, --non-interactive', 'Run without prompts')
  .option('-N, --name <name>', 'Agent name')`
);

// Add scaffold generation function
const scaffoldFn = `
async function scaffoldCanonicalStructure(agentDir, agent) {
  fs.mkdirSync(agentDir, { recursive: true });
  fs.writeFileSync(path.join(agentDir, 'manifest.ossa.yaml'), yaml.stringify(agent, { indent: 2 }));
  fs.writeFileSync(path.join(agentDir, 'README.md'), \`# \${agent.metadata.name}\\n\\n\${agent.metadata.description || 'OSSA Agent'}\\n\`);
  
  fs.mkdirSync(path.join(agentDir, 'schemas'), { recursive: true });
  fs.writeFileSync(path.join(agentDir, 'schemas', 'inputs.schema.json'), JSON.stringify({}, null, 2));
  fs.writeFileSync(path.join(agentDir, 'schemas', 'outputs.schema.json'), JSON.stringify({}, null, 2));
  fs.writeFileSync(path.join(agentDir, 'schemas', 'config.schema.json'), JSON.stringify({}, null, 2));

  fs.mkdirSync(path.join(agentDir, 'prompts'), { recursive: true });
  fs.writeFileSync(path.join(agentDir, 'prompts', 'system.md'), agent.spec.role || '');
  fs.writeFileSync(path.join(agentDir, 'prompts', 'developer.md'), '');

  fs.mkdirSync(path.join(agentDir, 'tools'), { recursive: true });
  
  fs.mkdirSync(path.join(agentDir, 'policies'), { recursive: true });
  fs.writeFileSync(path.join(agentDir, 'policies', 'policy.refs.yaml'), 'policies:\\n');
  fs.writeFileSync(path.join(agentDir, 'policies', 'approval-gates.yaml'), 'gates:\\n');

  fs.mkdirSync(path.join(agentDir, 'memory'), { recursive: true });
  fs.writeFileSync(path.join(agentDir, 'memory', 'memory.schema.json'), JSON.stringify({}, null, 2));

  fs.mkdirSync(path.join(agentDir, 'evals'), { recursive: true });
  fs.mkdirSync(path.join(agentDir, 'tests'), { recursive: true });
  fs.mkdirSync(path.join(agentDir, 'exports'), { recursive: true });
}
`;
code = code.replace(/export const wizardCommand = new Command\('wizard'\)/, scaffoldFn + '\nexport const wizardCommand = new Command(\'wizard\')');

// Replace action signature
code = code.replace(
  /\.action\(async \(options\?: \{ output\?: string; directory\?: string \}\) => \{/,
  `.action(async (options?: { out?: string; directory?: string; nonInteractive?: boolean; name?: string }) => {`
);

// Skip prompts if non-interactive
code = code.replace(
  /const agentName = await askWithValidation\(/g,
  `
      if (options?.nonInteractive) {
        agent.metadata = { name: options.name || 'default-agent', version: '1.0.0' };
        agent.spec = { role: 'Default role' };
        if (options.out) {
          await scaffoldCanonicalStructure(options.out, agent);
        }
        process.exit(0);
      }
      const agentName = await askWithValidation(`
);

// Update outputPath generation
code = code.replace(
  /let outputPath: string;[\s\S]*?fs\.writeFileSync\(outputPath, yamlContent, 'utf-8'\);/g,
  `
      let outputPath: string;
      if (useDirectory && options?.directory) {
        const agentDir = path.join(options.directory, agentName);
        await scaffoldCanonicalStructure(agentDir, agent);
        outputPath = path.join(agentDir, 'manifest.ossa.yaml');
      } else {
        outputPath = options?.out || 'agent.ossa.yaml';
        if (outputPath.endsWith('.yaml') || outputPath.endsWith('.yml')) {
          fs.writeFileSync(outputPath, yamlContent, 'utf-8');
        } else {
          // If out is a dir
          await scaffoldCanonicalStructure(outputPath, agent);
        }
      }
  `
);

fs.writeFileSync(file, code);
