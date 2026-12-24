# AGENTS.md

Project: **yuk-sholat** — GNOME Shell extension (TypeScript, GNOME 45+), fully offline prayer times powered by **adhan-js** with a bundled GeoNames city dataset.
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

`meson.build` installs `dist/extension.js`, `dist/prefs.js`, and
`src/data/cities.json` (renamed to `cities.json`) into the extension directory.
The extension process reads only GSettings; prefs reads `cities.json` from its
own extension directory (`this.path`).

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
  `src/notifications.ts`).
- Location/method settings are in **GSettings** (`country-code`, `location-id`,
  `location-name`, `latitude`, `longitude`, `timezone`, `calc-method`,
  `madhab`). The old myquran `city-id` / `city-name` keys were removed so
  existing installs reset to "No city selected".

## Offline calculation / adhan-js gotchas

GJS (SpiderMonkey) in GNOME Shell 50+ (including 51) does **NOT** expose a
global `fetch` (nor `XMLHttpRequest`). This extension is intentionally
**offline-only** and never performs HTTP requests — do not add network calls
or libsoup back.

- `adhan` (^4.4.6) is pure ESM JS with bundled TypeScript declarations; esbuild
  bundles it into `dist/extension.js`. No `gi://` imports in
  `src/calculation.ts`, `src/methods.ts`, `src/cities.ts`, `src/timezone.ts`,
  `src/prayer.ts` so tests run under Node.
- adhan 4.4.6 returns absolute `Date` instants (UTC based). It reads the
  **local** year/month/day from the supplied `Date`; construct it at noon
  (`new Date(y, m - 1, d, 12)`) so DST edge cases don't shift the day. Process
  timezone does not affect the returned instants (verified in tests).
- 4.4.6's `Coordinates` constructor takes only `(lat, lon)` — the third
  `utcOffset` argument in the develop README is **not** in 4.4.6. `PrayerTimes`
  also has no `isValid` property in 4.4.6; validate every `Date` with
  `Number.isFinite(date.getTime())` and return `null` for invalid days.
- 4.4.6 defaults `polarCircleResolution` to `Unresolved`; we set
  `PolarCircleResolution.AqrabBalad`. `highLatitudeRule` defaults to
  `MiddleOfTheNight`; we set `HighLatitudeRule.recommended(coordinates)` except
  for Moonsighting Committee.
- Kemenag (Indonesia) uses a custom preset following the upstream adhan-js
  proposal (issue #263 / adhan-swift PR #106) because it is not yet a released
  adhan preset: Fajr 20°, Isha 18°, `maghribAngle = 1`, `Rounding.Up`,
  adjustments `{ fajr: 2, sunrise: -4, dhuhr: 3, asr: 2, maghrib: 2, isha: 2 }`.
  `CalculationParameters` supports the 5th constructor argument in 4.4.6.
- Dhuha is computed as solar altitude **+4.5°** by running adhan again with
  `fajrAngle = -4.5` (pre-transit altitude), using the same rounding and an
  extra +2 min ihtiyat for Kemenag. Verified against Kemenag/myquran tables:
  Jakarta sunrise 05:34 → Dhuha 06:03. Imsak = Fajr − 10 min.
- Times are stored as absolute unix seconds; wall-clock `HH:MM` is formatted
  with `Intl.DateTimeFormat` in the selected city's IANA timezone
  (`src/timezone.ts`). GJS ships Intl with timezone support (verified).

## City data (GeoNames)

- `src/data/cities.json` is generated from GeoNames **cities5000** (~70k cities,
  245 countries, 371 timezones; 3.6 MB minified, ~1.3 MB gzipped) by
  `node scripts/generate-cities.mjs` (`npm run generate:cities`). Do not edit
  it by hand.
- License: GeoNames data is **CC BY 4.0** — keep attribution in README,
  `src/data/README.md`, and prefs Location group description.
- Data shape: `{ source, generated, timezones: string[], countries: [code,
  nameEn, nameId, regionsObj, [gid, name, lat, lon, tzIndex, admin1Code,
  asciiName?][]] }`. Rows are pre-sorted by population descending.
- **Do not import `cities.json` from a `.ts` file.** TypeScript `resolveJsonModule`
  would try to infer the huge JSON literal and slow/fail typechecking, and
  bundling it would bloat `prefs.js`. `prefs.ts` reads it at runtime via
  `GLib.file_get_contents(GLib.build_filenamev([this.path, 'cities.json']))`
  and passes the text to `parseCityDataset()`. It is installed by Meson and
  included in the release archive validation.
- The extension process never loads city data; it only reads the saved
  coordinates/timezone from GSettings.

## Typing gotchas (`@girs/*`)

- All `@girs/*` packages must stay on the **same generator line** (currently
  `5.6.0`). Mixing 4.x and 5.x installs two copies that both declare
  `gi://GLib` / `gi://GObject`, and the type results become arbitrary.
- `@girs/gnome-shell` tracks the GNOME major: `51.0.1` pulls `st-51`,
  `clutter-51`, `mtk-51`, `meta-51`, `shell-51`. Bumping it alone (without
  bumping the rest, and without updating `globals.d.ts` to the `-51` package
  names) leaves the old ambients in place.
- Every `@girs/*` package exposes its ambient declarations at
  `<pkg>/ambient` — e.g. `@girs/st-51/ambient`, `@girs/gtk-4.0/ambient`.
  Specifiers like `@girs/st-51/st-51-ambient` are not in `exports`; TypeScript
  **silently** fails to resolve them, and because `globals.d.ts` is a `.d.ts`,
  `skipLibCheck` hides the resulting error.
- `@girs/soup-3.0` was removed from dependencies and `globals.d.ts`; the
  extension no longer uses libsoup.
- GNOME Shell 51 **rejects an `async disable()`** in extensions ("explicitly
  disallow async disable() methods"). Keep `disable(): void` synchronous —
  see `src/extension.ts`.

## Release

- There is **no GitHub Actions/CI**. Releases are built locally with
  `devbox run release` and published manually as GitHub Releases.
- `scripts/release.sh` runs tests, bundles, stages via Meson with `DESTDIR`,
  validates required installed files (including `cities.json` and
  `schemas/gschemas.compiled`), and calls `scripts/make-release-zip.mjs`
  (pure Node ZIP writer, no `zip` package needed) to produce
  `dist/yuk-sholat@brilliantdjaka.my.id.zip` + `.sha256`.
- `install.sh` downloads the latest release asset (or `--version <tag>` /
  `--local <zip>`) and installs via `gnome-extensions install --force`.
- Full release workflow: `.agents/skills/release/SKILL.md`. Never push or
  publish without explicit user approval.

## Layout

```
src/          TypeScript sources
  extension.ts  shell-process entry point (indicator + countdown + menu)
  prefs.ts      preferences-process entry point (Country -> City picker + settings)
  calculation.ts  offline adhan-js calculation + Kemenag/Malaysia presets + Dhuha
  methods.ts    method/madhab metadata + country defaults (pure)
  cities.ts     cities.json parsing/search (pure)
  timezone.ts   Intl timezone/date helpers (pure)
  prayer.ts     momentsForDay + computeNextPrayer (pure)
  i18n.ts       locale catalogs + formatting
  notifications.ts  PrayerNotifications (owns the notification timeout)
  common.ts     shared pure helpers
  data/         cities.json + README (GeoNames cities5000, CC BY 4.0)
  locales/      en.json / id.json
dist/         esbuild output (extension.js, prefs.js) — installed by meson
schemas/      GSettings schema XML and compiled gschemas.compiled
build/        meson build dir (Ninja)
test/         Node test runner (unit tests)
  unit/       isolated unit tests (no network, no GJS)
  register.mjs  ESM loader hook (.js -> .ts) for importing src from tests
  loader.mjs    resolve hook used by register.mjs
  tsconfig.json  separate tsconfig including @types/node
metadata.json GNOME Shell extension metadata (uuid, shell-version, …)
meson.build   install rules -> ~/.local/share/gnome-shell/extensions/<uuid>/
bundle.mjs    esbuild config (bundles src/* -> dist/*, ESM for GJS)
install.sh    end-user installer (latest release, --version, or --local)
scripts/      release.sh + make-release-zip.mjs + generate-cities.mjs
docs/         calculation.md + codebase-explainer.html
.agents/skills/release/SKILL.md  general agent release checklist
```

## Tests

The project has a Node-based test suite (no test framework dependency — uses
Node's built-in `node:test` runner with native TypeScript type-stripping).

```bash
devbox run test         # typecheck (prod + test) + unit tests
devbox run test:unit    # isolated unit tests only (no network)
npm run test            # same as devbox run test
```

### When to run / update tests

- **After any edit to `src/`**, run `devbox run test` (typecheck + unit tests)
  before considering the task done. If `devbox run build` is also relevant,
  run it too.
- **When you change `src/calculation.ts` or `src/methods.ts`** (presets,
  country mappings, adjustments, madhab), update
  `test/unit/calculation.test.ts` and/or `test/unit/methods.test.ts`.
- **When you change `src/cities.ts` or regenerate data**, update
  `test/unit/cities.test.ts`.
- **When you change `src/prayer.ts` or `src/timezone.ts`**, update
  `test/unit/prayer.test.ts` / `test/unit/timezone.test.ts`.
- **When you change `src/i18n.ts` or locale JSON**, update
  `test/unit/i18n.test.ts`.
- If a test fails after an intentional behaviour change, fix the test to
  match the new intended behaviour — do not delete it.

### How it works (gotcha)

Pure modules (`calculation.ts`, `methods.ts`, `cities.ts`, `timezone.ts`,
`prayer.ts`, `i18n.ts`, `common.ts`) have no `gi://` imports so Node can load
them directly. `calculation.ts` imports `adhan` from `node_modules`; **the ESM
loader hook (`test/loader.mjs`) must only rewrite relative `.js` → `.ts`
specifiers whose parent URL is NOT inside `/node_modules/`** — otherwise it
rewrites adhan's own internal `./CalculationMethod.js` imports to `.ts` and
breaks tests. Keep that guard.

Tests import sources via `.js` specifiers (e.g. `../../src/calculation.js`) to
match `NodeNext` moduleResolution. `test/register.mjs` registers
`test/loader.mjs`; Node emits a benign `DEP0205` deprecation warning for
`module.register()`.

## Lint / typecheck commands to run after edits

- `npm run typecheck`  (or `devbox run tsc`) — TypeScript, no emit (production).
- `npm run typecheck:test` (or `devbox run tsc:test`) — typecheck the test suite.
- `devbox run lint`    — `gjs-lint src/` (best-effort; may not be installed).
- `devbox run build`   — bundle + meson configure + ninja (catches build errors).
- `devbox run test`    — typecheck + unit tests (run after edits to `src/`).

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

This project is fully offline: no API keys, no network requests, no HTTP
client. When adding new features:

- Keep dependencies minimal (currently only `adhan` at runtime, bundled at
  build time; everything else is devDependencies).
- Validate and encode all user input.
- Never hardcode secrets or API keys.
- Run security reviews periodically.
