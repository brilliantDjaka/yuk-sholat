#!/usr/bin/env bash
set -euo pipefail

UUID="yuk-sholat@brilliantdjaka.my.id"
REPO="brilliantDjaka/yuk-sholat"
ASSET="${UUID}.zip"
RELEASES_URL="https://github.com/${REPO}/releases"

VERSION=""
LOCAL_ZIP=""
TMP_DIR=""

usage() {
  cat <<EOF
Install the Yuk Sholat GNOME Shell extension from a GitHub release.

Usage:
  install.sh [--version <tag>] [--local <zip>]

Options:
  --version <tag>  Install a specific release tag (for example: v2).
                   Defaults to the latest GitHub release.
  --local <zip>    Install a release zip from disk (offline/development).
  -h, --help       Show this help.

Examples:
  curl -fsSL https://raw.githubusercontent.com/${REPO}/main/install.sh | bash
  bash install.sh --version v2
  bash install.sh --local dist/${ASSET}

The extension is installed for the current user only; do not run this with sudo.
EOF
}

die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

cleanup() {
  if [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

while [[ $# -gt 0 ]]; do
  case "$1" in
    --version)
      [[ $# -ge 2 ]] || die "--version requires a release tag"
      VERSION="$2"
      shift 2
      ;;
    --version=*)
      VERSION="${1#*=}"
      shift
      ;;
    --local)
      [[ $# -ge 2 ]] || die "--local requires a zip path"
      LOCAL_ZIP="$2"
      shift 2
      ;;
    --local=*)
      LOCAL_ZIP="${1#*=}"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "unknown option: $1 (try --help)"
      ;;
  esac
done

if [[ -n "$VERSION" && -n "$LOCAL_ZIP" ]]; then
  die "--version and --local cannot be used together"
fi

if [[ -n "$VERSION" && ! "$VERSION" =~ ^[A-Za-z0-9._-]+$ ]]; then
  die "invalid release tag: $VERSION"
fi

if [[ "$(id -u)" -eq 0 ]]; then
  die "run as your normal desktop user, not root"
fi

if ! command -v gnome-extensions >/dev/null 2>&1; then
  die "gnome-extensions was not found; run this inside a GNOME desktop session"
fi

if [[ -n "$LOCAL_ZIP" && ! -f "$LOCAL_ZIP" ]]; then
  die "local bundle not found: $LOCAL_ZIP"
fi

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/yuk-sholat-install.XXXXXX")"
bundle="$TMP_DIR/$ASSET"

if [[ -n "$LOCAL_ZIP" ]]; then
  cp -- "$LOCAL_ZIP" "$bundle"
else
  if [[ -n "$VERSION" ]]; then
    url="${RELEASES_URL}/download/${VERSION}/${ASSET}"
  else
    url="${RELEASES_URL}/latest/download/${ASSET}"
  fi

  printf 'Downloading %s\n' "$url"
  if command -v curl >/dev/null 2>&1; then
    curl -fL --retry 3 --connect-timeout 15 -o "$bundle" "$url" \
      || die "download failed; check that a release is published and the tag is correct"
  elif command -v wget >/dev/null 2>&1; then
    wget -O "$bundle" "$url" \
      || die "download failed; check that a release is published and the tag is correct"
  else
    die "curl or wget is required to download the release"
  fi
fi

[[ -s "$bundle" ]] || die "extension bundle is empty: $bundle"

printf 'Installing Yuk Sholat...\n'
if ! gnome-extensions install --force "$bundle"; then
  die "gnome-extensions could not install the bundle"
fi

printf 'Enabling %s...\n' "$UUID"
enabled=0
if gnome-extensions enable "$UUID" >/dev/null 2>&1; then
  if gnome-extensions list --enabled 2>/dev/null | grep -Fxq "$UUID"; then
    enabled=1
  fi
fi

if [[ "$enabled" -eq 1 ]]; then
  cat <<EOF

Yuk Sholat is installed and enabled.

Open Extensions -> Yuk Sholat -> Preferences to choose your country and city.
If this was an upgrade and the change is not visible, log out and back in.
EOF
else
  cat <<EOF

Yuk Sholat was installed, but GNOME Shell cannot enable it yet.
This is normal for a new install or an upgrade on Wayland.

Log out and log back in, then run:
  gnome-extensions enable ${UUID}

Then open Extensions -> Yuk Sholat -> Preferences to choose your country and city.
Check the status with:
  gnome-extensions info ${UUID}
EOF
fi
