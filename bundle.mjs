import * as esbuild from 'esbuild';

const ENTRYPOINTS = [
  { in: 'src/extension.ts', out: 'dist/extension.js' },
  { in: 'src/prefs.ts',     out: 'dist/prefs.js' },
];

const commonOptions = {
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  sourcemap: 'linked',
  logLevel: 'info',
  // GI imports and GNOME resource imports are external to the bundle;
  // they are resolved by GJS at runtime. esbuild's `external` accepts
  // exact strings or glob-style patterns (not JS regexes).
  external: [
    'gi://*',
    'resource://*',
    'gettext',
    'system',
    'cairo',
    'console',
    'gi',
  ],
};

await Promise.all(
  ENTRYPOINTS.map((entry) =>
    esbuild.build({
      ...commonOptions,
      entryPoints: [entry.in],
      outfile: entry.out,
    }),
  ),
);