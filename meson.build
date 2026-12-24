# No C/C++ language: the extension is pure JS/GJS + GSettings schema install,
# so no compiler toolchain (gcc/binutils/ar) is required.
project(
  'yuk-sholat',
  version: '1',
  license: 'GPL-3.0-or-later',
  meson_version: '>= 0.59.0',
)

uuid = 'yuk-sholat@brilliantdjaka.my.id'

# Install to the per-user GNOME Shell extensions directory, relative to the
# configured install prefix. For local dev, `meson setup -Dprefix=$HOME/.local`
# places files under ~/.local/share/gnome-shell/extensions/<uuid>/, which is
# where GNOME Shell loads user extensions from.
extensiondir = get_option('prefix') / 'share' / 'gnome-shell' / 'extensions' / uuid

install_data(
  'metadata.json',
  'icon.png',
  install_dir: extensiondir,
)

# Compile and install the GSettings schema.
schemasdir = extensiondir / 'schemas'
install_data(
  'schemas/org.gnome.shell.extensions.yuk-sholat.gschema.xml',
  install_dir: schemasdir,
)

# Compile the schema into a gschemas.compiled cache for runtime use.
gnome = import('gnome')
gnome.compile_schemas(
  build_by_default: true,
  depend_files: files('schemas/org.gnome.shell.extensions.yuk-sholat.gschema.xml'),
)

# Install the compiled cache alongside the XML source.
meson.add_install_script(
  'sh', '-c',
  'mkdir -p "$MESON_INSTALL_DESTDIR_PREFIX/share/gnome-shell/extensions/@0@/schemas" && '.format(uuid) +
  'glib-compile-schemas --targetdir "$MESON_INSTALL_DESTDIR_PREFIX/share/gnome-shell/extensions/@0@/schemas" "@1@/schemas"'.format(uuid, meson.current_source_dir()),
)

install_data(
  'dist/extension.js',
  'dist/prefs.js',
  install_dir: extensiondir,
)

# Bundled GeoNames cities5000 index, read by prefs.js when choosing a city.
install_data(
  'src/data/cities.json',
  rename: 'cities.json',
  install_dir: extensiondir,
)