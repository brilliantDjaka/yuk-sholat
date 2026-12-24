#!/usr/bin/env bash
set -euo pipefail

root_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root_dir"

for tool in node npm meson ninja glib-compile-schemas; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    printf 'error: required tool not found: %s\n' "$tool" >&2
    printf 'Run this from the devbox environment: devbox run release\n' >&2
    exit 1
  fi
done

uuid="$(node -p "JSON.parse(require('node:fs').readFileSync('metadata.json', 'utf8')).uuid")"
version="$(node -p "JSON.parse(require('node:fs').readFileSync('metadata.json', 'utf8')).version")"

if [[ -z "$uuid" || "$uuid" == "undefined" || -z "$version" || "$version" == "undefined" ]]; then
  printf 'error: metadata.json must define uuid and version\n' >&2
  exit 1
fi

if [[ ! -d node_modules ]]; then
  printf '==> Installing npm dependencies\n'
  npm ci
fi

printf '==> Running tests\n'
npm run test

printf '==> Bundling extension\n'
npm run bundle

work_dir="$(mktemp -d "${TMPDIR:-/tmp}/yuk-sholat-release.XXXXXX")"
trap 'rm -rf "$work_dir"' EXIT

printf '==> Staging install tree\n'
meson setup "$work_dir/build" "$root_dir" -Dprefix=/usr >/dev/null
ninja -C "$work_dir/build" >/dev/null
DESTDIR="$work_dir/stage" meson install -C "$work_dir/build" >/dev/null

extension_dir="$work_dir/stage/usr/share/gnome-shell/extensions/$uuid"

required_files=(
  "metadata.json"
  "extension.js"
  "prefs.js"
  "cities.json"
  "icon.png"
  "schemas/org.gnome.shell.extensions.yuk-sholat.gschema.xml"
  "schemas/gschemas.compiled"
)

for file in "${required_files[@]}"; do
  if [[ ! -f "$extension_dir/$file" ]]; then
    printf 'error: staged release is missing %s\n' "$file" >&2
    exit 1
  fi
done

output_dir="$root_dir/dist"
output_path="$output_dir/$uuid.zip"
mkdir -p "$output_dir"

printf '==> Creating release archive\n'
node scripts/make-release-zip.mjs "$extension_dir" "$output_path" >/dev/null

printf '\nRelease built successfully.\n'
printf '  UUID:      %s\n' "$uuid"
printf '  Version:   %s\n' "$version"
printf '  Expected tag: v%s\n' "$version"
printf '  Archive:   dist/%s.zip\n' "$uuid"
printf '  Checksum:  dist/%s.zip.sha256\n' "$uuid"
printf '  SHA-256:   %s\n' "$(awk '{print $1}' "$output_path.sha256")"
printf '\nPublishing is manual (no GitHub Actions). Follow .agents/skills/release/SKILL.md.\n'
