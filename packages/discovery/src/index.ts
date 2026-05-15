import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export type WellKnownOssa = {
  version: string;
  spec?: string;
  schemas: Record<string, string>;
  openapi?: Record<string, string>;
};

export async function loadWellKnownFromRepo(repoRoot: string): Promise<WellKnownOssa> {
  const raw = await readFile(join(repoRoot, '.well-known/ossa.json'), 'utf8');
  return JSON.parse(raw) as WellKnownOssa;
}

export async function fetchWellKnown(origin: string): Promise<WellKnownOssa> {
  const base = origin.replace(/\/$/, '');
  const url = `${base}/.well-known/ossa.json`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status}`);
  }
  return (await res.json()) as WellKnownOssa;
}
