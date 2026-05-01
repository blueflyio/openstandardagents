const fs = require('fs');
const Ajv = require('ajv');
const schema = JSON.parse(fs.readFileSync('./spec/v0.5/agent.schema.json', 'utf8'));
const ajv = new Ajv({ strict: false });
const validate = ajv.compile(schema);
const existingManifest = {
  apiVersion: 'ossa.bluefly.io/v0.5',
  kind: 'Agent',
  metadata: {
    name: 'test-agent',
    version: '1.0.0'
  },
  spec: {
    role: 'Test agent',
    tools: []
  }
};
console.log(validate(existingManifest));
if (!validate(existingManifest)) console.log(validate.errors);
