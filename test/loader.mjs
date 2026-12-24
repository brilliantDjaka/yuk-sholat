// ESM resolve hook: rewrite `./foo.js` -> `./foo.ts` so Node can load the
// TypeScript sources directly (Node strips types natively).
//
// Only rewrites relative specifiers from project sources — imports inside
// node_modules (e.g. adhan's own `./CalculationMethod.js`) must keep pointing
// at the shipped JavaScript files.

export async function resolve(specifier, context, nextResolve) {
  const parent = context.parentURL ?? '';
  const isRelative = specifier.startsWith('./') || specifier.startsWith('../');
  if (isRelative && specifier.endsWith('.js') && !parent.includes('/node_modules/')) {
    const candidate = specifier.slice(0, -3) + '.ts';
    return nextResolve(candidate, context);
  }
  return nextResolve(specifier, context);
}
