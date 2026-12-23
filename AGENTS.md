# AGENTS.md

Project: **yuk-sholat** — GNOME Shell extension (TypeScript, GNOME 45+).
Extension UUID: `yuk-sholat@brilliantdjaka.my.id`

## Tooling

This project uses [devbox](https://www.jetify.com/devbox) to provide a reproducible
toolchain (meson, ninja, gjs, node, esbuild, typescript, gtk4, libadwaita, …).
Enter the shell with `devbox shell` — all build commands below assume you are
inside it (or have the same tools on PATH).

## Build

```bash
# 0. Once per checkout (or after package-lock.json changes)
npm ci

# 1. Bundle TypeScript -> dist/ (esbuild, ESM for GJS)
devbox run bundle          # or: node bundle.mjs

# 2. Typecheck (no emit)
devbox run tsc             # or: npm run typecheck

# 3. Configure meson (per-user install prefix -> ~/.local)
meson setup --reconfigure -Dprefix=$HOME/.local build

# 4. Compile & install into ~/.local/share/gnome-shell/extensions/<uuid>/
ninja -C build install
```

Compile only (bundle + meson configure + ninja; does NOT install):
`devbox run build`.
Install (build dir already configured):
`devbox run install` (== `ninja -C build && meson install -C build`).
Build a release archive (runs tests, stages the install tree, writes
`dist/yuk-sholat@brilliantdjaka.my.id.zip` + `.sha256`):
`devbox run release`.

> Gotcha: meson caches absolute paths (e.g. the devbox profile `pkg-config`
> location) in `build/`. If you move the project directory, delete `build/`
> first (`rm -rf build`) — `--reconfigure` will otherwise fail with
> `FileNotFoundError` on the stale `.devbox` path.

## Run / reload in GNOME Shell

Target: GNOME 45–51. Currently developed against GNOME Shell 51 (Wayland).

```bash
# Enable the extension (registers it with the running Shell)
gnome-extensions enable yuk-sholat@brilliantdjaka.my.id

# Disable
gnome-extensions disable yuk-sholat@brilliantdjaka.my.id

# Convenience script (disable then enable)
devbox run reload
```

### Reloading code changes

GNOME Shell only scans `~/.local/share/gnome-shell/extensions/` at startup, and
on **Wayland** there is no in-place shell restart (`Alt+F2 r` is X11-only).
Therefore, to pick up edited `extension.js` / `prefs.js`:

1. `ninja -C build install`  (rebuild + reinstall)
2. `gnome-extensions disable yuk-sholat@brilliantdjaka.my.id`
3. `gnome-extensions enable  yuk-sholat@brilliantdjaka.my.id`

If `enable` reports the extension is not found / not active after a code change,
**log out and back in** (or reboot). On Wayland this is the only guaranteed way
to reload extension code that has already been imported.

> Note: `org.gnome.Shell.Eval` (used to be a way to hot-reload via DBus) is
> disabled by default since GNOME 45 unless the shell is started with
> `--unsafe-mode`. Do not rely on it.

### Reloading metadata without a logout (`metadata.json` only)

The Shell caches each extension's `metadata.json` in memory at scan time, so
`gnome-extensions disable/enable` alone keeps reporting the **old**
`shell-version`/`version` and a stale `State: OUT OF DATE` — even though the
file on disk is correct. Toggling the version-validation key forces the Shell
to re-read every `metadata.json` from disk and re-enable extensions:

```bash
gsettings set org.gnome.shell disable-extension-version-validation true
gsettings set org.gnome.shell disable-extension-version-validation false
```

This refreshes **metadata only**. `js/ui/extensionSystem.js` loads the bundle
with a plain `import(extensionJs.get_uri())`, so the ESM module cache still
serves the old code — edited `extension.js` / `prefs.js` still need a logout.

## Verify it is loaded

```bash
gnome-extensions list | grep yuk-sholat
gnome-extensions info  yuk-sholat@brilliantdjaka.my.id
# Look for: State: ACTIVE, Enabled: Yes, error: (empty)
```

DBus equivalent:
```bash
gdbus call --session \
  --dest org.gnome.Shell.Extensions \
  --object-path /org/gnome/Shell/Extensions \
  --method org.gnome.Shell.Extensions.GetExtensionInfo \
  'yuk-sholat@brilliantdjaka.my.id'
```

## Debugging

```bash
# Watch GNOME Shell logs for this extension
journalctl --user -f | grep -iE 'yuk-sholat|yuk_sholat'

# Today's errors only
journalctl --user --since today | grep -iE 'yuk-sholat|ERROR|JS ERROR'
```

Looking glass (REPL / inspector): run `lg` or
`gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
--method org.gnome.Shell.Eval "Main.createLookingGlass()"` (requires unsafe mode).

## UUID rules (gotcha)

GNOME Shell validates the extension uuid against
`^[a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+$` and the Extensions portal lowercases /
normalises entries. The previous uuid `yuk-sholat@brilliantDjaka` (capital `D`)
failed to register after install; the current
`yuk-sholat@brilliantdjaka.my.id` loads correctly. Keep the uuid lowercase and
in sync across `metadata.json`, `meson.build`, and any reload scripts.

## Notifications / GSettings gotchas

- Use the **string** `Main.notify(title, body)` for extension notifications —
  verified against `js/ui/main.js` in tags 45.0 through 51.0 (and matching the
  `@girs/gnome-shell` typings). It posts a transient banner on the "System"
  source; there is no icon parameter in this API.
- GSettings schema XML: `<key>` does **not** accept `<ranges>`, `<min>`, or
  `<max>` children — `glib-compile-schemas` rejects the entire file. Enforce
  numeric bounds in code and in the prefs UI (e.g. `Gtk.Adjustment`
  lower/upper).
- `GLib.timeout_add_seconds` is **not** wall-clock: after a suspend the
  callback fires late on resume. Prayer-time notifications therefore skip
  events that fire more than 30 s past their target time (see
  `_updateNotifications` in `src/extension.ts`).

## HTTP / `fetch` gotcha

GJS (SpiderMonkey) in GNOME Shell 50+ (including 51) does **NOT** expose a
global `fetch` (nor `XMLHttpRequest`). Any code that calls `fetch()` will throw
`fetch is not defined` at runtime — both in the extension process
(gnome-shell) and in the preferences process (a separate `gjs` instance).
There is a stale comment in older revisions claiming GJS ships WHATWG Fetch;
that is wrong.

Use **libsoup 3** for HTTP instead:

```ts
import Soup from 'gi://Soup';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

const session = new Soup.Session();
const msg = Soup.Message.new('GET', url);
const bytes = await new Promise<GLib.Bytes>((resolve, reject) => {
  session.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, null, (_s, res) => {
    try { resolve(session.send_and_read_finish(res)); }
    catch (e) { reject(e); }
  });
});
const text = new TextDecoder().decode(bytes.get_data() ?? new Uint8Array());
```

`gi://Soup` resolves at runtime because gnome-shell links against libsoup 3
(typelib shipped with the gnome-shell derivation). For type-checking, install
`@girs/soup-3.0` and import its ambient module in `globals.d.ts`:

```ts
import '@girs/soup-3.0/ambient';   // declares `gi://Soup` and `gi://Soup?version=3.0`
```

Note: every `@girs/*` package exposes its ambient declarations at
`<pkg>/ambient` — e.g. `@girs/st-51/ambient`, `@girs/clutter-51/ambient`,
`@girs/gtk-4.0/ambient`. Specifiers like `@girs/st-51/st-51-ambient` are not
in `exports`; TypeScript **silently** fails to resolve them, and because
`globals.d.ts` is a `.d.ts`, `skipLibCheck` hides the resulting error. Verify
with:

```bash
node_modules/.bin/tsc --noEmit -p tsconfig.json --traceResolution \
  | grep "@girs.*was not resolved"   # expect no output
```

## Typing gotchas (`@girs/*`)

- All `@girs/*` packages must stay on the **same generator line** (currently
  `5.6.0`). Mixing 4.x and 5.x installs two copies that both declare
  `gi://GLib` / `gi://GObject`, and the type results become arbitrary.
- `@girs/gnome-shell` tracks the GNOME major: `51.0.1` pulls `st-51`,
  `clutter-51`, `mtk-51`, `meta-51`, `shell-51`. Bumping it alone (without
  bumping the rest, and without updating `globals.d.ts` to the `-51` package
  names) leaves the old ambients in place.
- GNOME Shell 51 **rejects an `async disable()`** in extensions (“explicitly
  disallow async disable() methods”). Keep `disable(): void` synchronous —
  see `src/extension.ts`.

## Release

- There is **no GitHub Actions/CI**. Releases are built locally with
  `devbox run release` and published manually as GitHub Releases.
- `scripts/release.sh` runs tests, bundles, stages via Meson with `DESTDIR`,
  validates required installed files, and calls `scripts/make-release-zip.mjs`
  (pure Node ZIP writer, no `zip` package needed) to produce
  `dist/yuk-sholat@brilliantdjaka.my.id.zip` + `.sha256`.
- `install.sh` downloads the latest release asset (or `--version <tag>` /
  `--local <zip>`) and installs via `gnome-extensions install --force`.
- Full release workflow: `.agents/skills/release/SKILL.md`. Never push or
  publish without explicit user approval.

## Layout

```
src/          TypeScript sources
  extension.ts  shell-process entry point (kept small; indicator + lifecycle)
  prefs.ts      preferences-process entry point (Adw UI + city search)
  common.ts     shared pure helpers (panel position, notify-minutes bounds)
  prayer.ts     pure prayer math (parseMoments/computeNextPrayer, no GI)
  i18n.ts       locale catalogs + formatting
  notifications.ts  PrayerNotifications (owns the notification timeout)
  api/        sholat.ts (pure-TS client, no GI imports) + soup-backend.ts (libsoup)
  locales/    en.json / id.json
dist/         esbuild output (extension.js, prefs.js) — installed by meson
schemas/      GSettings schema XML and compiled gschemas.compiled
build/        meson build dir ( Ninja )
test/         Node test runner (unit + integration)
  lib/        test-only HTTP backends (MockHttpBackend, FetchHttpBackend)
  unit/       isolated unit tests (no network)
  integration/ live API tests (skipped when offline)
  tsconfig.json  separate tsconfig including @types/node
  register.mjs   ESM loader hook (.js -> .ts) for importing src from tests
  loader.mjs     resolve hook used by register.mjs
metadata.json GNOME Shell extension metadata (uuid, shell-version, …)
meson.build   install rules -> ~/.local/share/gnome-shell/extensions/<uuid>/
bundle.mjs    esbuild config (bundles src/* -> dist/*)
install.sh    end-user installer (latest release, --version, or --local)
scripts/      release.sh (devbox release build) + make-release-zip.mjs
.agents/skills/release/SKILL.md  general agent release checklist
```

## Tests

The project has a Node-based test suite (no test framework dependency — uses
Node 26's built-in `node:test` runner with native TypeScript type-stripping).

```bash
devbox run test             # typecheck (prod + test) + unit tests
devbox run test:unit        # isolated unit tests only (no network)
devbox run test:integration # live API tests (auto-skip when offline)
npm run test               # same as `devbox run test`
```

Integration tests can be force-skipped: `YUK_SHOLAT_INTEGRATION=0 devbox run test:integration`.

### When to run / update tests

- **After any edit to `src/`**, run `devbox run test` (typecheck + unit tests)
  before considering the task done. If `devbox run build` is also relevant,
  run it too.
- **When you change `src/api/sholat.ts`** (signatures, URL building, error
  handling, response shapes), **update the tests to match** — add or adjust
  cases in `test/unit/sholat-client.test.ts` so the new behaviour is covered.
  Do not leave the test suite describing old behaviour.
- **When you change `src/prayer.ts`** (moment parsing, next-prayer
  selection), update `test/unit/prayer.test.ts` to match the new behaviour.
- **When you add a new `SholatClient` method or change a response shape**,
  add a unit test for it (URL + happy path + at least one error path) and,
  if it hits a new endpoint, an integration test in
  `test/integration/sholat-api.test.ts`.
- If a test fails after an intentional behaviour change, fix the test to
  match the new intended behaviour — do not delete it.

### How it works (gotcha)

`src/api/sholat.ts` is **pure TypeScript** (no `gi://` imports) so Node can
load it directly. The libsoup HTTP backend lives in `src/api/soup-backend.ts`
and is imported only by `extension.ts` / `prefs.ts` at runtime. `SholatClient`
takes an injectable `HttpBackend`; tests pass `MockHttpBackend` (unit) or
`FetchHttpBackend` (integration, uses Node's global `fetch`).

Tests import sources via `.js` specifiers (e.g. `../../src/api/sholat.js`) to
match `NodeNext` moduleResolution. `test/register.mjs` registers an ESM
resolve hook (`test/loader.mjs`) that rewrites `.js` -> `.ts` so Node can load
the TypeScript files. Node 26 emits a `DEP0205` deprecation warning for
`module.register()`; this is benign (`module.registerHooks()` is not yet
available in this Node version).

## Lint / typecheck commands to run after edits

- `npm run typecheck`  (or `devbox run tsc`) — TypeScript, no emit (production).
- `npm run typecheck:test` (or `devbox run tsc:test`) — typecheck the test suite.
- `devbox run lint`    — `gjs-lint src/` (best-effort; may not be installed).
- `devbox run build`   — bundle + meson configure + ninja (catches build errors).
- `devbox run test`    — typecheck + unit tests (run after edits to `src/api/`).

## Self-correction

This file is a living document. While working in this repo, verify the facts
above against the actual codebase/toolchain and **fix AGENTS.md on the spot**
if you find it out of date or inaccurate. Concretely:

- If a command in this file (`devbox run …`, `npm run …`, `meson …`, etc.)
  fails or does not match what `devbox.json` / `package.json` / `meson.build`
  actually define, update the command here to match reality.
- If the UUID, GNOME Shell target version, file layout, or any other structural
  fact drifts from what `metadata.json`, `meson.build`, and the source tree
  show, correct it here and keep the three in sync
  (`metadata.json` ↔ `meson.build` ↔ `AGENTS.md`).
- If you discover a new gotcha, reload trick, debug recipe, or build pitfall
  while doing a task, add it to the relevant section rather than keeping it
  only in your working memory.
- Prefer editing this file over silently working around a stale instruction.
  Leave the file more accurate than you found it.

Do **not** rewrite or reorganize whole sections unless necessary — make the
minimal targeted edit that corrects the inaccuracy, and keep the existing
tone/formatting.

## Security

This project has undergone a security review (see `SECURITY-REVIEW-REPORT.md`).
Key findings:

- **Minimal dependency footprint** — only devDependencies (esbuild, typescript, @girs/*)
- **No secrets or credentials** in source code
- **Proper input encoding** — all user input encoded with `encodeURIComponent()`
- **No vulnerable patterns** — no injection, XSS, or SSRF vulnerabilities

When adding new features:
- Keep dependencies minimal
- Validate and encode all user input
- Never hardcode secrets or API keys
- Run security reviews periodically