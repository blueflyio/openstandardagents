import { defineConfig } from 'tsup';

// RW-002A (Source Repair): the published flat @bluefly/openstandardagents could not run standalone because its CLI
// imported the PRIVATE @bluefly/ossa-* workspace siblings (unpublished) plus third-party deps the root package never
// declared. Fix = bundle ONLY the first-party ESM siblings (inline them), and keep third-party deps EXTERNAL so npm
// installs them from the root package's declared `dependencies` (commander/ajv/zod/yaml/did-resolver/...). Bundling
// third-party CJS (e.g. commander) into ESM breaks at runtime ("Dynamic require not supported"), so they stay external.
export default defineConfig({
  entry: ['src/cli.ts'],
  format: ['esm'],
  dts: true,
  clean: true,
  noExternal: [/^@bluefly\//],
  // Bundled first-party siblings transitively inline CJS deps (e.g. node-fetch/whatwg-url via web-did-resolver)
  // that call require() at runtime. Provide a real createRequire so those resolve, instead of hitting esbuild's
  // "Dynamic require not supported" stub.
  banner: { js: "import { createRequire as __ossaCR } from 'module'; const require = __ossaCR(import.meta.url);" },
});
