import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const _ = (s: string): string => s;

export default class YukSholatPreferences extends ExtensionPreferences {
  override fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    const page = new Adw.PreferencesPage({
      title: _('Yuk Sholat'),
      icon_name: 'preferences-system-symbolic',
    });
    const group = new Adw.PreferencesGroup({ title: _('General') });
    const row = new Adw.ActionRow({
      title: _('City'),
      subtitle: _('Choose a city for prayer times (not wired up yet)'),
    });
    group.add(row);
    page.add(group);
    window.add(page);

    return Promise.resolve();
  }
}

void Gtk;