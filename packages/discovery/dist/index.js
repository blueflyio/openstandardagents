// src/index.ts
import { readFile } from "fs/promises";
import { join } from "path";
async function loadWellKnownFromRepo(repoRoot) {
  const raw = await readFile(join(repoRoot, ".well-known/ossa.json"), "utf8");
  return JSON.parse(raw);
}
async function fetchWellKnown(origin) {
  const base = origin.replace(/\/$/, "");
  const url = `${base}/.well-known/ossa.json`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status}`);
  }
  return await res.json();
}
export {
  fetchWellKnown,
  loadWellKnownFromRepo
};
