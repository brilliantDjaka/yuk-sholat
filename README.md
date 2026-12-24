# 🕌 Yuk Sholat

**Prayer times (jadwal sholat) indicator for GNOME Shell** — a clean, always-in-sight countdown to the next prayer, right in your top bar. Fully **offline**: calculations run locally with [adhan-js](https://github.com/batoulapps/adhan-js), and a bundled city index covers countries worldwide.

![GNOME Shell top bar with prayer countdown](https://placehold.co/1200x300/1e1e2e/ffffff?text=Yuk+Sholat+%E2%80%94+Fajr+2h%3A45m&font=roboto)

> **Yuk sholat!** ("Let's pray!" in Indonesian) — because the best reminder is the one that never leaves your screen.

## ✨ Features

- **Live countdown** to the next prayer directly in the top bar — `Fajr 2h:45m`
- **All 8 daily times**: Imsak, Fajr, Sunrise, Dhuha, Dhuhr, Asr, Maghrib, Isha
- **Works offline** — no HTTP API, no network permissions, no server dependency
- **Country → City picker** — bundled GeoNames `cities5000` dataset (~70k cities, 245 countries)
- **Calculation method** — automatic by country (Indonesia uses a Kemenag preset) or manual override
- **Madhab** — Shafi'i or Hanafi for Asr, automatic by country or manual override
- **Prayer notifications** — at prayer time and/or N minutes before
- **GNOME 45 → 51** support

## 📸 Screenshots
<img width="1181" height="462" alt="Screenshot From 2026-08-14 05-04-45" src="https://github.com/user-attachments/assets/1e91d957-ccb3-4b1a-b770-31776a904843" />
<img width="761" height="635" alt="Screenshot From 2026-08-14 05-05-01" src="https://github.com/user-attachments/assets/74f31039-5f5b-43ac-b958-07c7ca037ace" />

## 🛠️ Installation

> This extension is not yet published on [extensions.gnome.org](https://extensions.gnome.org/). Install it from a [GitHub Release](https://github.com/brilliantDjaka/yuk-sholat/releases).

### Quick install

```bash
curl -fsSL https://raw.githubusercontent.com/brilliantDjaka/yuk-sholat/main/install.sh | bash
```

The installer downloads the latest release, installs it for your user (no sudo), and tries to enable it. If GNOME Shell has not picked up the new install or upgrade yet, log out and back in, then run:

```bash
gnome-extensions enable yuk-sholat@brilliantdjaka.my.id
```

Prefer to inspect the script first?

```bash
curl -fsSLO https://raw.githubusercontent.com/brilliantDjaka/yuk-sholat/main/install.sh
less install.sh
bash install.sh
```

Pin a specific release or install a local build:

```bash
bash install.sh --version v2
bash install.sh --local dist/yuk-sholat@brilliantdjaka.my.id.zip
```

### Manual (from a release zip)

Download `yuk-sholat@brilliantDjaka.my.id.zip` from [Releases](https://github.com/brilliantDjaka/yuk-sholat/releases), then:

```bash
gnome-extensions install --force yuk-sholat@brilliantdjaka.my.id.zip
```

Restart the Shell (log out and back in on Wayland), then enable it:

```bash
gnome-extensions enable yuk-sholat@brilliantdjaka.my.id
```

### Configure

Open **GNOME Extensions → Yuk Sholat → Settings**, then:

1. **Country** → choose your country.
2. **City** → choose a city from that country (searchable; largest cities are listed first).
3. Optionally override **Calculation method** (default: Auto by country) or **Madhab** (default: Auto by country).

The top-bar label updates immediately. Upgrading from the old myquran.com API version resets the location to "No city selected" — pick your country and city again.

### From source

Requires the build tools in the project's devbox shell (or the same tools on your `PATH`): `node`, `esbuild`, `typescript`, `meson`, `ninja`, `glib-compile-schemas`.

```bash
# 1. Enter the reproducible devbox toolchain
devbox shell

# 2. Install Node build/test dependencies (once, or after lockfile changes)
npm ci

# 3. Bundle TypeScript → dist/, configure meson, compile & install
#    to ~/.local/share/gnome-shell/extensions/<uuid>/
devbox run build

# 4. Enable the extension
gnome-extensions enable yuk-sholat@brilliantdjaka.my.id
```

Re-install after code changes (build dir already configured):

```bash
devbox run install
```

## 🏗️ Development

The extension is written in **TypeScript** and bundled to ESM for GJS with esbuild; meson handles install & GSettings schema compilation. The city dataset (`src/data/cities.json`) is installed next to `prefs.js` by Meson.

```bash
devbox shell          # enter the reproducible toolchain

devbox run bundle     # TypeScript → dist/ (esbuild)
devbox run tsc        # typecheck (no emit)
devbox run test       # typecheck (prod + test) + unit tests
devbox run lint       # gjs-lint src/ (best-effort)
devbox run reload     # disable + enable the extension
devbox run release    # tests + bundle + dist/<uuid>.zip (+ .sha256)
```

To regenerate the bundled city index from GeoNames (maintainer-only; needs network):

```bash
npm run generate:cities   # or: node scripts/generate-cities.mjs
```

### Releasing

Releases are built locally with devbox and published manually — there is no GitHub Actions CI.

1. Update `version` in `metadata.json` (the tag will be `v<version>`).
2. Run `devbox run release`; it runs tests, bundles, stages the Meson install tree, validates the required files (including `cities.json` and `gschemas.compiled`), and writes `dist/yuk-sholat@brilliantdjaka.my.id.zip` plus `.sha256`.
3. Verify the archive and checksum. Optionally smoke-test it with `bash install.sh --local dist/yuk-sholat@brilliantdjaka.my.id.zip`.
4. Commit the version bump, create tag `v<version>`, and push them.
5. Upload the zip and `.sha256` as a GitHub Release (web UI or `gh release create`). Do not leave the release as a draft if the one-line installer should see it.

The full agent checklist lives in [`.agents/skills/release/SKILL.md`](.agents/skills/release/SKILL.md).

### Project layout

```
src/            TypeScript sources
  extension.ts    shell-process entry point (indicator + countdown/menu lifecycle)
  prefs.ts        preferences-process entry point (Country/City picker + settings)
  calculation.ts  offline adhan-js calculation + Kemenag/Malaysia presets + Dhuha
  methods.ts      calculation method/madhab metadata + country defaults
  cities.ts       city dataset parsing/search (pure TS)
  timezone.ts     Intl timezone/date helpers
  prayer.ts       pure prayer helpers (momentsForDay, computeNextPrayer)
  i18n.ts         locale catalogs + formatting
  notifications.ts  PrayerNotifications (owns the notification timeout)
  common.ts       shared pure helpers
  data/           cities.json (GeoNames cities5000, CC BY 4.0) + README
  locales/        en.json / id.json
dist/           esbuild output (extension.js, prefs.js) + release archives
schemas/        GSettings schema XML and compiled gschemas.compiled
build/          meson build dir (Ninja)
scripts/        release.sh, make-release-zip.mjs, generate-cities.mjs
docs/           calculation notes + codebase explainer
test/           Node test runner (unit tests)
  unit/         isolated unit tests (no network, no GJS)
  register.mjs  ESM loader hook (.js -> .ts) for importing src from tests
  loader.mjs    resolve hook used by register.mjs
metadata.json   GNOME Shell extension metadata (uuid, shell-version, …)
meson.build     install rules -> ~/.local/share/gnome-shell/extensions/<uuid>/
bundle.mjs      esbuild config (bundles src/* -> dist/*)
install.sh      end-user installer (latest release, --version, or --local)
```

## 🧪 Testing

No test-framework dependency — Node's built-in `node:test` runner with native TypeScript type-stripping.

```bash
devbox run test        # typecheck (prod + test) + unit tests
devbox run test:unit   # isolated unit tests only (no network)
```

Tests cover the Kemenag/Malaysia/other calculation methods, country→method/madhab defaults, timezone formatting, prayer countdown selection, city search, and i18n.

## 🧩 How it works

- **`src/calculation.ts`** — computes prayer times offline with adhan-js from latitude/longitude + date + method/madhab. Includes a Kemenag (Indonesia) preset and Dhuha at 4.5° solar altitude.
- **`src/methods.ts`** — method presets and country defaults (e.g. Indonesia → Kemenag, Saudi Arabia → Umm al-Qura, US/UK → Moonsighting Committee, Pakistan/India → Karachi).
- **`src/timezone.ts`** — resolves the city's local date and formats HH:MM in the city's IANA timezone; times are stored as absolute unix seconds so countdowns and notifications stay correct.
- **`src/cities.ts` + `src/data/cities.json`** — offline GeoNames index used by preferences for the Country → City picker.
- **`src/extension.ts`** — top-bar indicator, dropdown schedule, countdown, and notification arming.
- **`src/prefs.ts`** — libadwaita preferences: Country → City pickers, calculation method, madhab, display and notification settings.

## 📦 Dependencies

- [adhan-js](https://github.com/batoulapps/adhan-js) — MIT, high-precision offline prayer-time calculations
- [GeoNames](https://www.geonames.org/) `cities5000` — city data, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [devbox](https://www.jetify.com/devbox) — reproducible dev toolchain
- GNOME Shell 45–51, GJS, libadwaita — no libsoup/network requirement

## ⚖️ License

GPL-3.0-or-later (see [LICENSE](LICENSE)).

## 🙏 Credits

- Prayer calculations: [Adhan JS](https://github.com/batoulapps/adhan-js) (MIT)
- City data: [GeoNames](https://www.geonames.org/) (CC BY 4.0)
- Extension icon: [Mosque icons created by Icon Home - Flaticon](https://www.flaticon.com/free-icons/mosque)
