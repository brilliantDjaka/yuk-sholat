// Load GJS + GNOME Shell ambient module declarations so that
// `gi://St`, `gi://Gtk`, `gi://Adw`, `gi://Gio`, etc., and
// `resource:///org/gnome/shell/extensions/extension.js`
// resolve to typed declarations from @girs/* packages.
import '@girs/gjs/ambient';
import '@girs/gjs/dom';
import '@girs/gnome-shell/ambient';
import '@girs/gnome-shell/extensions/ambient';
import '@girs/gnome-shell/extensions/extension/ambient';
import '@girs/gnome-shell/extensions/prefs/ambient';

// GIR packages used directly by this extension. Every @girs package exposes
// its ambient declarations at `<pkg>/ambient`; any other specifier is absent
// from the package `exports` and silently fails to resolve here because
// `skipLibCheck` swallows the error in this .d.ts file.
import '@girs/st-51/ambient';
import '@girs/clutter-51/ambient';
import '@girs/gtk-4.0/ambient';
import '@girs/adw-1/ambient';
import '@girs/gio-2.0/ambient';
import '@girs/glib-2.0/ambient';
import '@girs/gobject-2.0/ambient';

// NOTE: GJS (SpiderMonkey) in GNOME Shell 50+ (including 51) does NOT expose a
// global `fetch`. This extension is fully offline (adhan-js + bundled GeoNames
// city data), so it does not make HTTP requests at all.

export {};