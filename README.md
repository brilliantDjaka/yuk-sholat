# 🕌 Yuk Sholat

**Prayer times (jadwal sholat) indicator for GNOME Shell** — a clean, always-in-sight countdown to the next prayer, right in your top bar. Powered by the [myquran.com API](https://api.myquran.com/v3/).

![GNOME Shell top bar with prayer countdown](https://placehold.co/1200x300/1e1e2e/ffffff?text=Yuk+Sholat+%E2%80%94+Fajr+2h%3A45m&font=roboto)

> **Yuk sholat!** ("Let's pray!" in Indonesian) — because the best reminder is the one that never leaves your screen.

## ✨ Features

- **Live countdown** to the next prayer directly in the top bar — `Fajr 2h:45m`
- **All 7 times** for the day: Imsak, Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha
- **City search** in preferences — type-ahead search across all Indonesian kabupaten/kota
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

Download `yuk-sholat@brilliantdjaka.my.id.zip` from [Releases](https://github.com/brilliantDjaka/yuk-sholat/releases), then:

```bash
gnome-extensions install --force yuk-sholat@brilliantdjaka.my.id.zip
```

Restart the Shell (log out and back in on Wayland), then enable it:

```bash
gnome-extensions enable yuk-sholat@brilliantdjaka.my.id
```

### Configure

Open **GNOME Extensions → Yuk Sholat → Settings**, search for your city, and select it. The top-bar label updates immediately.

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

The extension is written in **TypeScript** and bundled to ESM for GJS with esbuild; meson handles install & GSettings schema compilation.

```bash
devbox shell          # enter the reproducible toolchain

devbox run bundle     # TypeScript → dist/ (esbuild)
devbox run tsc        # typecheck (no emit)
devbox run test       # typecheck (prod + test) + unit tests
devbox run lint       # gjs-lint src/ (best-effort)
devbox run reload     # disable + enable the extension
devbox run release    # tests + bundle + dist/<uuid>.zip (+ .sha256)
```

### Releasing

Releases are built locally with devbox and published manually — there is no GitHub Actions CI.

1. Update `version` in `metadata.json` (the tag will be `v<version>`).
2. Run `devbox run release`; it runs tests, bundles, stages the Meson install tree, validates the required files (including `gschemas.compiled`), and writes `dist/yuk-sholat@brilliantdjaka.my.id.zip` plus `.sha256`.
3. Verify the archive and checksum. Optionally smoke-test it with `bash install.sh --local dist/yuk-sholat@brilliantdjaka.my.id.zip`.
4. Commit the version bump, create tag `v<version>`, and push them.
5. Upload the zip and `.sha256` as a GitHub Release (web UI or `gh release create`). Do not leave the release as a draft if the one-line installer should see it.

The full agent checklist lives in [`.agents/skills/release/SKILL.md`](.agents/skills/release/SKILL.md).

### Project layout

```
src/            TypeScript sources
  api/          pure-TS API client (sholat.ts) + libsoup backend (soup-backend.ts)
dist/           esbuild output (extension.js, prefs.js) + release archives
schemas/        GSettings schema XML + compiled cache
scripts/        release.sh and make-release-zip.mjs
install.sh      end-user installer (downloads latest release or --local)
test/           Node `node:test` suite (unit + integration)
docs/           API reference & notes
```

## 🧪 Testing

No test-framework dependency — Node 26's built-in `node:test` runner with native TypeScript type-stripping.

```bash
devbox run test              # typecheck + unit tests
devbox run test:unit         # isolated unit tests (no network)
devbox run test:integration  # live API tests (auto-skip when offline)
```

## 🧩 How it works

- **`src/api/sholat.ts`** — pure TypeScript client for the [myquran.com v3 API](https://api.myquran.com/v3/), with an injectable `HttpBackend` so tests run headless in Node.
- **`src/api/soup-backend.ts`** — libsoup 3 transport (GJS has no `fetch` in GNOME Shell 50+ — this is the correct approach).
- **`src/extension.ts`** — top-bar indicator + dropdown schedule and countdown logic.
- **`src/prefs.ts`** — libadwaita preferences with type-ahead city search.

## 📦 Dependencies

- [myquran.com API](https://api.myquran.com/v3/) — prayer times sourced from Kementerian Agama RI (official Indonesian government data)
- [devbox](https://www.jetify.com/devbox) — reproducible dev toolchain
- GNOME Shell 45–51, GJS, libsoup 3, libadwaita

## ⚖️ License

GPL-3.0-or-later (see [LICENSE](LICENSE)).

## 🙏 Credits

- Extension icon: [Mosque icons created by Icon Home - Flaticon](https://www.flaticon.com/free-icons/mosque)
