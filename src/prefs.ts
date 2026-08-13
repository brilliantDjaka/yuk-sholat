import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { SholatClient, SholatError, type Location } from './api/sholat.js';
import { SoupHttpBackend } from './api/soup-backend.js';

const _ = (s: string): string => s;

const SCHEMA_ID = 'org.gnome.shell.extensions.yuk-sholat';
const KEY_CITY_ID = 'city-id';
const KEY_CITY_NAME = 'city-name';

export default class YukSholatPreferences extends ExtensionPreferences {
  private _settings?: Gio.Settings;
  private _client = new SholatClient(new SoupHttpBackend());
  private _searchTimeoutId?: number;
  private _resultCity = new WeakMap<Gtk.ListBoxRow, Location>();

  override fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    this._settings = this.getSettings(SCHEMA_ID);

    const page = new Adw.PreferencesPage({
      title: _('Yuk Sholat'),
      icon_name: 'preferences-system-symbolic',
    });

    const group = new Adw.PreferencesGroup({ title: _('Location') });

    const selectedId = this._settings.get_string(KEY_CITY_ID);
    const selectedName = this._settings.get_string(KEY_CITY_NAME);

    const cityRow = new Adw.ActionRow({
      title: _('City'),
      subtitle: selectedId ? selectedName || selectedId : _('No city selected'),
    });

    const chooseButton = Gtk.Button.new_with_label(_('Choose…'));
    chooseButton.set_valign(Gtk.Align.CENTER);
    chooseButton.connect('clicked', () => this._openCityDialog(window));
    cityRow.add_suffix(chooseButton);
    cityRow.set_activatable_widget(chooseButton);

    // Keep reference so the closure inside connect above captures it and
    // the selected-city row can be updated later.
    void cityRow;

    group.add(cityRow);
    page.add(group);
    window.add(page);

    this._settings.connect(`changed::${KEY_CITY_ID}`, () => {
      const id = this._settings!.get_string(KEY_CITY_ID);
      const name = this._settings!.get_string(KEY_CITY_NAME);
      cityRow.subtitle = id ? name || id : _('No city selected');
    });

    return Promise.resolve();
  }

  private _openCityDialog(parent: Gtk.Window): void {
    const dialog = new Adw.PreferencesWindow({
      title: _('Choose City'),
      transient_for: parent,
      modal: true,
      default_width: 420,
      default_height: 560,
      destroy_with_parent: true,
    });

    const page = new Adw.PreferencesPage({ title: _('Choose City') });
    const searchGroup = new Adw.PreferencesGroup({
      title: _('Search'),
      description: _('Type a city name to look up available locations.'),
    });

    const entryRow = new Adw.EntryRow({
      title: _('City name'),
      show_apply_button: true,
    });
    searchGroup.add(entryRow);
    page.add(searchGroup);

    const resultsGroup = new Adw.PreferencesGroup({ title: _('Results') });
    const resultsList = new Gtk.ListBox({
      selection_mode: Gtk.SelectionMode.SINGLE,
      visible: false,
      css_classes: ['boxed-list'],
    });
    resultsGroup.add(resultsList);
    page.add(resultsGroup);

    const statusRow = new Adw.ActionRow({
      title: _('Start typing to search for a city.'),
    });
    resultsList.append(statusRow);
    resultsList.visible = true;

    resultsList.connect('row-activated', (_list: Gtk.ListBox, row: Gtk.ListBoxRow) => {
      if (row === statusRow) return;
      const city = this._resultCity.get(row);
      if (city) {
        this._saveCity(city);
        this._clearResults(resultsList, statusRow, _('City saved: ') + city.lokasi);
      }
    });

    entryRow.connect('apply', () => {
      const text = entryRow.get_text().trim();
      this._scheduleSearch(text, resultsList, statusRow);
    });

    entryRow.connect('changed', () => {
      const text = entryRow.get_text().trim();
      if (!text) {
        this._clearResults(resultsList, statusRow, _('Start typing to search for a city.'));
        return;
      }
      this._scheduleSearch(text, resultsList, statusRow);
    });

    dialog.add(page);
    dialog.present();
  }

  private _scheduleSearch(
    keyword: string,
    resultsList: Gtk.ListBox,
    statusRow: Adw.ActionRow,
  ): void {
    if (this._searchTimeoutId !== undefined) {
      GLib.source_remove(this._searchTimeoutId);
      this._searchTimeoutId = undefined;
    }

    if (!keyword) {
      this._clearResults(resultsList, statusRow, _('Start typing to search for a city.'));
      return;
    }

    statusRow.title = _('Searching…');
    this._clearRows(resultsList, statusRow);

    this._searchTimeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 0, () => {
      this._searchTimeoutId = undefined;
      this._performSearch(keyword, resultsList, statusRow).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        statusRow.title = message || _('Search failed.');
        this._clearRows(resultsList, statusRow);
        resultsList.visible = true;
      });
      return GLib.SOURCE_REMOVE;
    });
  }

  private async _performSearch(
    keyword: string,
    resultsList: Gtk.ListBox,
    statusRow: Adw.ActionRow,
  ): Promise<void> {
    let cities: Location[];
    try {
      cities = await this._client.findCities(keyword);
    } catch (err) {
      this._clearRows(resultsList, statusRow);
      statusRow.title =
        err instanceof SholatError && err.status === 404
          ? _('No cities found.')
          : _('Search failed.');
      resultsList.visible = true;
      return;
    }

    this._clearRows(resultsList, statusRow);

    if (cities.length === 0) {
      statusRow.title = _('No cities found.');
      resultsList.visible = true;
      return;
    }

    statusRow.title = _('%d result(s)').replace('%d', String(cities.length));

    for (const city of cities.slice(0, 50)) {
      const row = new Adw.ActionRow({
        title: city.lokasi,
        subtitle: city.id,
      });
      row.set_cursor_from_name ? row.set_cursor_from_name('pointer') : undefined;
      this._resultCity.set(row, city);
      resultsList.append(row);
    }

    resultsList.visible = true;
  }

  private _clearResults(
    resultsList: Gtk.ListBox,
    statusRow: Adw.ActionRow,
    message: string,
  ): void {
    this._clearRows(resultsList, statusRow);
    statusRow.title = message;
    resultsList.visible = true;
  }

  private _clearRows(resultsList: Gtk.ListBox, keep: Gtk.Widget): void {
    let child = resultsList.get_first_child();
    while (child) {
      const next = child.get_next_sibling();
      if (child !== keep) {
        resultsList.remove(child);
      }
      child = next;
    }
  }

  private _saveCity(city: Location): void {
    if (!this._settings) return;
    this._settings.set_string(KEY_CITY_ID, city.id);
    this._settings.set_string(KEY_CITY_NAME, city.lokasi);
  }
}

void Gtk;
void GObject;
