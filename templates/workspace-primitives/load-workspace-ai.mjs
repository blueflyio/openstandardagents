/**
 * Merge root ai.json with context_hub.context_authority_path (canonical platform bundle).
 * Root overlay wins on key conflicts so thin root can override pointers without duplicating services.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

function isPlainObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x);
}

export function deepMerge(base, overlay) {
  if (!isPlainObject(base)) return overlay;
  const out = { ...base };
  for (const k of Object.keys(overlay)) {
    const bo = base[k];
    const ov = overlay[k];
    if (isPlainObject(bo) && isPlainObject(ov)) {
      out[k] = deepMerge(bo, ov);
    } else {
      out[k] = ov;
    }
  }
  return out;
}

export function loadWorkspaceAi(root) {
  const rootPath = join(root, 'ai.json');
  const rootAi = JSON.parse(readFileSync(rootPath, 'utf-8'));
  const delegate = rootAi.context_hub?.context_authority_path;
  if (!delegate) return rootAi;
  const hubPath = join(root, delegate);
  if (!existsSync(hubPath)) return rootAi;
  const hubAi = JSON.parse(readFileSync(hubPath, 'utf-8'));
  return deepMerge(hubAi, rootAi);
}
