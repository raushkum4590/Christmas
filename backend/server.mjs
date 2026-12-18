// Vercel entrypoint. Vercel requires this file to exist before the build runs, so it is committed;
// `npm run build:vercel` (see build-vercel.mjs) creates the self-contained bundle it re-exports.
export { default } from './dist/server.mjs';
