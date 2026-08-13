// Node ESM loader hook: rewrites `.js` import specifiers to `.ts` so that
// test files can import the TypeScript sources using the same `.js` suffix
// that `tsc` / `NodeNext` moduleResolution expects.
//
// Usage:  node --import ./test/register.mjs --test test/**/*.test.ts
//
// This is the modern `module.register()` API (replaces `--loader`).
// A deprecation warning (DEP0205) is emitted by Node 26 but the hook works;
// `module.registerHooks()` is not yet available in this Node version.

import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

register(
  'file:///home/brian/Projects/project-serius/yuk-sholat/test/loader.mjs',
  pathToFileURL('./'),
);