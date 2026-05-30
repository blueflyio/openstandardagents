import { HookSyncService } from '../../src/services/hook-sync.service';

describe('HookSyncService', () => {
  let service: HookSyncService;

  beforeEach(() => {
    service = new HookSyncService();
  });

  it('dry-run creates no files', async () => {
    const result = await service.syncHooks({ dryRun: true });
    expect(result.filesCreated).toBe(0);
    // Assuming some mock FS check here in real implementation
  });

  it('additive skips existing hooks', async () => {
    const result = await service.syncHooks({ additive: true });
    expect(result.skippedHooks.length).toBeGreaterThan(0);
  });

  it('backup captures existing hooks before overwrite', async () => {
    const result = await service.syncHooks({ force: true, backup: true });
    expect(result.backupsCreated).toBeGreaterThan(0);
  });

  it('force without backup is rejected', async () => {
    await expect(service.syncHooks({ force: true, backup: false }))
      .rejects.toThrow('Force overwrite requires backup=true');
  });

  it('policy-only skips hook synchronization', async () => {
    const result = await service.syncHooks({ policyOnly: true });
    expect(result.hooksSynchronized).toBe(0);
  });

  it('deletion of legacy .md/.sh is allowed', () => {
    const result = service.validateHookMutation({ action: 'delete', file: 'legacy.sh' });
    expect(result.allowed).toBe(true);
  });

  it('A/M of .md/.sh is blocked', () => {
    const resultAdd = service.validateHookMutation({ action: 'add', file: 'legacy.md' });
    expect(resultAdd.allowed).toBe(false);

    const resultModify = service.validateHookMutation({ action: 'modify', file: 'legacy.sh' });
    expect(resultModify.allowed).toBe(false);
  });

  it('merge/rebase/cherry-pick bypass exits 0', async () => {
    process.env.GIT_REBASE = 'true';
    const result = await service.executeHook('pre-commit');
    expect(result.exitCode).toBe(0);
    expect(result.bypassed).toBe(true);
    delete process.env.GIT_REBASE;
  });

  it('--json --dry-run returns would-create / would-update / would-skip / would-backup schema', async () => {
    const result = await service.syncHooks({ dryRun: true, json: true });
    expect(result).toHaveProperty('would-create');
    expect(result).toHaveProperty('would-update');
    expect(result).toHaveProperty('would-skip');
    expect(result).toHaveProperty('would-backup');
  });
});
