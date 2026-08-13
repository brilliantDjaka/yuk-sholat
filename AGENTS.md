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
# 1. Bundle TypeScript -> dist/ (esbuild, ESM for GJS)
devbox run bundle          # or: node bundle.mjs

# 2. Typecheck (no emit)
devbox run tsc             # or: npm run typecheck

# 3. Configure meson (per-user install prefix -> ~/.local)
meson setup --reconfigure -Dprefix=$HOME/.local build

# 4. Compile & install into ~/.local/share/gnome-shell/extensions/<uuid>/
ninja -C build install
```

One-liner for steps 1+3+4: `devbox run build`.
Re-install only (after a code change, build dir already configured):
`devbox run install` (== `ninja -C build && meson install -C build`).

## Run / reload in GNOME Shell

Target: GNOME 45–50. Currently developed against GNOME Shell 50 (Wayland).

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

## HTTP / `fetch` gotcha

GJS (SpiderMonkey) in GNOME Shell 50 does **NOT** expose a global `fetch`
(nor `XMLHttpRequest`). Any code that calls `fetch()` will throw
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

Note: the package exports are `@girs/soup-3.0/ambient`, **not**
`@girs/soup-3.0/soup-3.0-ambient` (the latter is not in `exports` in
package.json and TS will silently fail to resolve it).

## Layout

```
src/          TypeScript sources (extension.ts, prefs.ts, api/…)
dist/         esbuild output (extension.js, prefs.js) — installed by meson
schemas/      GSettings schema XML and compiled gschemas.compiled
build/        meson build dir ( Ninja )
metadata.json GNOME Shell extension metadata (uuid, shell-version, …)
meson.build   install rules -> ~/.local/share/gnome-shell/extensions/<uuid>/
bundle.mjs    esbuild config (bundles src/* -> dist/*)
```

## Lint / typecheck commands to run after edits

- `npm run typecheck`  (or `devbox run tsc`) — TypeScript, no emit.
- `devbox run lint`    — `gjs-lint src/` (best-effort; may not be installed).
- `devbox run build`   — bundle + meson configure + ninja (catches build errors).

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