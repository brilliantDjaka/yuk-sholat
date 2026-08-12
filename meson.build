project(
  'yuk-sholat',
  'c',
  version: '1',
  license: 'GPL-3.0-or-later',
  meson_version: '>= 0.59.0',
  default_options: ['warning_level=2'],
)

uuid = 'yuk-sholat@brilliantdjaka.my.id'

# Install to the per-user GNOME Shell extensions directory, relative to the
# configured install prefix. For local dev, `meson setup -Dprefix=$HOME/.local`
# places files under ~/.local/share/gnome-shell/extensions/<uuid>/, which is
# where GNOME Shell loads user extensions from.
extensiondir = get_option('prefix') / 'share' / 'gnome-shell' / 'extensions' / uuid

install_data(
  'metadata.json',
  install_dir: extensiondir,
)

install_data(
  'dist/extension.js',
  'dist/prefs.js',
  install_dir: extensiondir,
)