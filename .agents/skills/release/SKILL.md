---
name: release
description: Build, verify, and manually publish a yuk-sholat GNOME Shell extension release from the local devbox environment. Use when preparing, cutting, or publishing a version release. Releases are built locally and published manually; never add or rely on GitHub Actions.
---

# Release yuk-sholat

Releases are built locally with devbox and published manually as GitHub
Releases. There is no CI. Never push commits or tags, create a GitHub Release,
or upload assets unless the maintainer explicitly asks for that action.

## Source of truth

- Extension version: `version` in `metadata.json`.
- Release tag: `v<version>` (for example, version `2` → `v2`).
- Extension UUID: read from `metadata.json`; it is also the archive basename.
- Release archive: `dist/<uuid>.zip`.
- Checksum file: `dist/<uuid>.zip.sha256`.

## Workflow

1. **Inspect the repository.**
   - Run `git status --short` and check existing tags with `git tag --list`.
   - Review changes since the previous release tag.
   - Confirm the target version with the maintainer before changing it.

2. **Bump the version when requested.**
   - Update only the `version` field in `metadata.json` (unless another file is
     intentionally tied to the release version).
   - Do not tag or commit until the release build passes and the maintainer
     asks for it.

3. **Build and test the release locally.**
   - Run `devbox run release`.
   - This runs production/test typechecks and unit tests, bundles the
     extension, stages the Meson install tree, checks required files including
     the compiled GSettings schema, and writes the zip plus `.sha256`.
   - Confirm the printed version and expected tag match the intended release.
   - If tests fail, fix them before continuing. Never publish a broken build.

4. **Verify the artifacts.**
   - Confirm the archive has files at its root (no wrapping directory), including
     `metadata.json`, `extension.js`, `prefs.js`, `cities.json`, icons, the
     schema XML, and `schemas/gschemas.compiled`.
   - Verify the checksum file matches the archive (`sha256sum -c` from `dist/`).
   - If a GNOME session is available, smoke-test the artifact with:
     `bash install.sh --local "dist/<uuid>.zip"`.
     On Wayland, log out and back in if GNOME Shell does not reload the
     extension immediately.

5. **Commit and tag only when authorized.**
   - Commit the release changes, then create the version tag, e.g.
     `git tag -a "v<version>" -m "Release v<version>"`.
   - Do not push anything. Pushing is a separate action that requires explicit
     instruction from the maintainer.

6. **Publish manually only when authorized.**
   - Publishing requires the release commit and tag to be pushed already.
   - Use the GitHub web UI or `gh`, for example:

     ```bash
     gh release create "v<version>" \
       "dist/<uuid>.zip" \
       "dist/<uuid>.zip.sha256" \
       --verify-tag \
       --title "v<version>" \
       --generate-notes
     ```

   - Ensure the release is not marked as a draft if the installer should see
     it as the latest release. Never configure a GitHub Actions workflow.

7. **Verify the published release.**
   - Confirm the public latest-release download URL resolves:
     `https://github.com/brilliantDjaka/yuk-sholat/releases/latest/download/<uuid>.zip`
   - Re-test the public installer command if possible.
   - If an artifact is wrong after publishing, publish a new version instead of
     silently replacing the release archive.
