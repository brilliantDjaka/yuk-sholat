// ESM resolve hook: rewrite `./foo.js` -> `./foo.ts` so Node can load the
// TypeScript sources directly (Node 26 strips types natively).
//
// Only rewrites relative specifiers ending in `.js` — leaves bare specifiers
// (like `node:test`) and `gi://` (never seen here, but harmless) untouched.

export async function resolve(specifier, context, nextResolve) {
  if (specifier.endsWith('.js')) {
    const candidate = specifier.slice(0, -3) + '.ts';
    return nextResolve(candidate, context);
  }
  return nextResolve(specifier, context);
}