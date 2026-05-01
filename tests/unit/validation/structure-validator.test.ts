import * as fs from 'fs';
import * as path from 'path';
import {
  validateAgentsStructure,
  validateWorkspaceStructure,
  dryRunInit,
  dryRunSync
} from '../../../src/validation/structure-validator.js';
import { AGENTS_DIR } from '../../../src/utils/constants.js';

jest.mock('fs', () => {
  const actualFs = jest.requireActual('fs');
  return {
    ...actualFs,
    existsSync: jest.fn((p: string) => actualFs.existsSync(p)),
    readFileSync: jest.fn((p: string, enc: any) => actualFs.readFileSync(p, enc)),
    statSync: jest.fn((p: string) => actualFs.statSync(p)),
    readdirSync: jest.fn((p: string) => actualFs.readdirSync(p)),
  };
});
jest.mock('path', () => {
  const actualPath = jest.requireActual('path');
  return {
    ...actualPath,
    resolve: jest.fn((...args) => actualPath.resolve(...args)),
    join: jest.fn((...args) => actualPath.join(...args)),
    basename: jest.fn((...args) => actualPath.basename(...args)),
    relative: jest.fn((...args) => actualPath.relative(...args)),
  };
});

describe('StructureValidator', () => {
  const cwd = '/test-cwd';
  
  beforeEach(() => {
    jest.clearAllMocks();
    (path.resolve as jest.Mock).mockImplementation((...args) => args.join('/'));
  });

  describe('validateAgentsStructure', () => {
    it('should fail if .agents root does not exist', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      const result = validateAgentsStructure({ cwd });
      expect(result.target).toBe('.agents');
      expect(result.overall).toBe('fail');
      expect(result.checks.some(c => c.name === `dir:${AGENTS_DIR}` && c.status === 'fail')).toBe(true);
    });

    it('should pass for a fully compliant .agents directory', () => {
      (fs.existsSync as jest.Mock).mockImplementation((p: string) => {
        // Return true for required dirs and registry.yaml
        if (p.includes(AGENTS_DIR)) return true;
        return false;
      });
      (fs.statSync as jest.Mock).mockImplementation((p: string) => ({
        isDirectory: () => !p.endsWith('.yaml') && !p.endsWith('.json') && !p.endsWith('.md'),
        isFile: () => p.endsWith('.yaml') || p.endsWith('.json') || p.endsWith('.md'),
      }));
      (fs.readFileSync as jest.Mock).mockReturnValue('yamlContent: true');
      (fs.readdirSync as jest.Mock).mockReturnValue([]);

      const result = validateAgentsStructure({ cwd, scanSecrets: false, checkRegistrySync: false, validateManifests: false });
      
      // Because we mocked readdirSync to return empty, checkRegistrySync = false avoids extra logic.
      expect(result.overall).toBe('pass');
    });
  });

  describe('validateWorkspaceStructure', () => {
    it('should fail if .agents-workspace root does not exist', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      const result = validateWorkspaceStructure({ cwd });
      expect(result.target).toBe('.agents-workspace');
      expect(result.overall).toBe('fail');
    });
  });

  describe('dryRunInit', () => {
    it('should report creation of required directories and files', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      const changes = dryRunInit(cwd);
      expect(changes.length).toBeGreaterThan(0);
      expect(changes.every(c => c.action === 'create')).toBe(true);
    });

    it('should report skips for existing items', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);

      const changes = dryRunInit(cwd);
      expect(changes.length).toBeGreaterThan(0);
      expect(changes.every(c => c.action === 'skip')).toBe(true);
    });
  });

  describe('dryRunSync', () => {
    it('should report creation of missing .agents directory', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      const changes = dryRunSync(cwd);
      expect(changes.some(c => c.path === `${AGENTS_DIR}/` && c.action === 'create')).toBe(true);
    });
  });
});
