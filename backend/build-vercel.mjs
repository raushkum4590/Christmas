// Bundles the API into one self-contained ES module for Vercel: dist/server.mjs.
// Everything (express, pg, drizzle, ...) is inlined, so the deployed function does not depend on
// where npm workspaces put node_modules or on how Vercel compiles TypeScript.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/server.ts'],
  outfile: 'dist/server.mjs',
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  sourcemap: false,
  // pg tries to load the optional native driver; it is not installed and not needed.
  external: ['pg-native'],
  // CommonJS packages inside an ESM bundle call require() for Node built-ins: provide one.
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  logLevel: 'info',
});
