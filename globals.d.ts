// Load GJS + GNOME Shell ambient module declarations so that
// `gi://St`, `gi://Gtk`, `gi://Adw`, `gi://Gio`, etc., and
// `resource:///org/gnome/shell/extensions/extension.js`
// resolve to typed declarations from @girs/* packages.
import '@girs/gjs/gjs-ambient';
import '@girs/gjs/dom';
import '@girs/gnome-shell/ambient';
import '@girs/gnome-shell/extensions/ambient';
import '@girs/gnome-shell/extensions/extension/ambient';
import '@girs/gnome-shell/extensions/prefs/ambient';

// GIR packages used directly by this extension.
import '@girs/st-18/st-18-ambient';
import '@girs/gtk-4.0/gtk-4.0-ambient';
import '@girs/adw-1/adw-1-ambient';
import '@girs/gio-2.0/gio-2.0-ambient';
import '@girs/glib-2.0/glib-2.0-ambient';
import '@girs/gobject-2.0/gobject-2.0-ambient';
import '@girs/soup-3.0/ambient';

// NOTE: GJS (SpiderMonkey) in GNOME Shell 50 does NOT expose a global
// `fetch`. Use libsoup 3 (gi://Soup?version=3.0) for HTTP instead.

export {};