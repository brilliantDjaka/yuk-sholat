import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { SholatClient, SholatError, type Location } from './api/sholat.js';
import { SoupHttpBackend } from './api/soup-backend.js';
import { normalizeLang, type Lang } from './i18n.js';

const _ = (s: string): string => s;

const SCHEMA_ID = 'org.gnome.shell.extensions.yuk-sholat';
const KEY_CITY_ID = 'city-id';
const KEY_CITY_NAME = 'city-name';
const KEY_LANGUAGE = 'language';
const KEY_SHOW_CITY = 'show-city';
const KEY_SHOW_CALENDAR = 'show-calendar';
const KEY_PANEL_POSITION = 'panel-position';
const KEY_NOTIFY_ON = 'notify-on-prayer';
const KEY_NOTIFY_BEFORE = 'notify-before-prayer';
const KEY_NOTIFY_BEFORE_MINUTES = 'notify-before-prayer-minutes';
const NOTIFY_BEFORE_MINUTES_MIN = 1;
const NOTIFY_BEFORE_MINUTES_MAX = 120;

const PANEL_POSITIONS = ['left', 'center', 'right'] as const;
type PanelPosition = (typeof PANEL_POSITIONS)[number];

function normalizePanelPosition(value: string | undefined): PanelPosition {
  if (value === 'left' || value === 'center' || value === 'right') return value;
  return 'right';
}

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
    chooseButton.connect('clicked', () => this._openCityDialog(window, cityRow));
    cityRow.add_suffix(chooseButton);
    cityRow.set_activatable_widget(chooseButton);

    void cityRow;

    group.add(cityRow);

    const langRow = new Adw.ComboRow({
      title: _('Language'),
      subtitle: _('Prayer names and date format'),
      model: new Gtk.StringList({ strings: ['English', 'Indonesia'] }),
    });
    const current = normalizeLang(this._settings.get_string(KEY_LANGUAGE));
    langRow.set_selected(current === 'id' ? 1 : 0);
    langRow.connect('notify::selected', () => {
      const next: Lang = langRow.selected === 1 ? 'id' : 'en';
      this._settings!.set_string(KEY_LANGUAGE, next);
    });
    group.add(langRow);

    page.add(group);

    const displayGroup = new Adw.PreferencesGroup({ title: _('Display') });

    const showCityRow = new Adw.SwitchRow({
      title: _('Show city'),
      subtitle: _('Show the city name in the menu header'),
      active: this._settings.get_boolean(KEY_SHOW_CITY),
    });
    showCityRow.connect('notify::active', () => {
      this._settings!.set_boolean(KEY_SHOW_CITY, showCityRow.active);
    });
    displayGroup.add(showCityRow);

    const showCalendarRow = new Adw.SwitchRow({
      title: _('Show calendar'),
      subtitle: _('Show the date in the menu header'),
      active: this._settings.get_boolean(KEY_SHOW_CALENDAR),
    });
    showCalendarRow.connect('notify::active', () => {
      this._settings!.set_boolean(KEY_SHOW_CALENDAR, showCalendarRow.active);
    });
    displayGroup.add(showCalendarRow);

    const positionRow = new Adw.ComboRow({
      title: _('Status bar position'),
      subtitle: _('Where to place the indicator in the top bar'),
      model: new Gtk.StringList({ strings: ['Left', 'Center', 'Right'] }),
    });
    const currentPosition = normalizePanelPosition(this._settings.get_string(KEY_PANEL_POSITION));
    positionRow.set_selected(PANEL_POSITIONS.indexOf(currentPosition));
    positionRow.connect('notify::selected', () => {
      const next = PANEL_POSITIONS[positionRow.selected] ?? 'right';
      this._settings!.set_string(KEY_PANEL_POSITION, next);
    });
    displayGroup.add(positionRow);

    page.add(displayGroup);

    const notifyGroup = new Adw.PreferencesGroup({ title: _('Notifications') });

    const notifyOnRow = new Adw.SwitchRow({
      title: _('Notify at prayer time'),
      subtitle: _('Show a notification when each prayer time arrives'),
      active: this._settings.get_boolean(KEY_NOTIFY_ON),
    });
    notifyOnRow.connect('notify::active', () => {
      this._settings!.set_boolean(KEY_NOTIFY_ON, notifyOnRow.active);
    });
    notifyGroup.add(notifyOnRow);

    const notifyBeforeRow = new Adw.SwitchRow({
      title: _('Notify before prayer time'),
      subtitle: _('Show a notification before each prayer time'),
      active: this._settings.get_boolean(KEY_NOTIFY_BEFORE),
    });

    const notifyBeforeAdjustment = new Gtk.Adjustment({
      lower: NOTIFY_BEFORE_MINUTES_MIN,
      upper: NOTIFY_BEFORE_MINUTES_MAX,
      value: this._settings.get_int(KEY_NOTIFY_BEFORE_MINUTES),
      step_increment: 1,
      page_increment: 5,
    });
    notifyBeforeAdjustment.connect('value-changed', () => {
      this._settings!.set_int(KEY_NOTIFY_BEFORE_MINUTES, Math.round(notifyBeforeAdjustment.value));
    });
    const notifyBeforeMinutesRow = new Adw.SpinRow({
      title: _('Minutes before prayer'),
      subtitle: _('How many minutes before each prayer time to notify'),
      adjustment: notifyBeforeAdjustment,
      climb_rate: 1,
      digits: 0,
    });
    notifyBeforeMinutesRow.visible = notifyBeforeRow.active;

    notifyBeforeRow.connect('notify::active', () => {
      this._settings!.set_boolean(KEY_NOTIFY_BEFORE, notifyBeforeRow.active);
      notifyBeforeMinutesRow.visible = notifyBeforeRow.active;
    });
    notifyGroup.add(notifyBeforeRow);
    notifyGroup.add(notifyBeforeMinutesRow);

    page.add(notifyGroup);
    window.add(page);

    this._settings.connect(`changed::${KEY_SHOW_CITY}`, () => {
      const active = this._settings!.get_boolean(KEY_SHOW_CITY);
      if (showCityRow.active !== active) showCityRow.active = active;
    });

    this._settings.connect(`changed::${KEY_SHOW_CALENDAR}`, () => {
      const active = this._settings!.get_boolean(KEY_SHOW_CALENDAR);
      if (showCalendarRow.active !== active) showCalendarRow.active = active;
    });

    this._settings.connect(`changed::${KEY_PANEL_POSITION}`, () => {
      const pos = normalizePanelPosition(this._settings!.get_string(KEY_PANEL_POSITION));
      const idx = PANEL_POSITIONS.indexOf(pos);
      if (positionRow.selected !== idx) positionRow.set_selected(idx);
    });

    this._settings.connect(`changed::${KEY_NOTIFY_ON}`, () => {
      const active = this._settings!.get_boolean(KEY_NOTIFY_ON);
      if (notifyOnRow.active !== active) notifyOnRow.active = active;
    });

    this._settings.connect(`changed::${KEY_NOTIFY_BEFORE}`, () => {
      const active = this._settings!.get_boolean(KEY_NOTIFY_BEFORE);
      if (notifyBeforeRow.active !== active) {
        notifyBeforeRow.active = active;
        notifyBeforeMinutesRow.visible = active;
      }
    });

    this._settings.connect(`changed::${KEY_NOTIFY_BEFORE_MINUTES}`, () => {
      const value = this._settings!.get_int(KEY_NOTIFY_BEFORE_MINUTES);
      if (notifyBeforeAdjustment.value !== value) notifyBeforeAdjustment.value = value;
    });

    this._settings.connect(`changed::${KEY_CITY_ID}`, () => {
      const id = this._settings!.get_string(KEY_CITY_ID);
      const name = this._settings!.get_string(KEY_CITY_NAME);
      cityRow.subtitle = id ? name || id : _('No city selected');
    });

    this._settings.connect(`changed::${KEY_LANGUAGE}`, () => {
      const lang = normalizeLang(this._settings!.get_string(KEY_LANGUAGE));
      langRow.set_selected(lang === 'id' ? 1 : 0);
    });

    return Promise.resolve();
  }

  private _openCityDialog(parent: Gtk.Window, cityRow: Adw.ActionRow): void {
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
        cityRow.subtitle = city.lokasi;
        dialog.close();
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
      row.activatable = true;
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
    this._settings.set_string(KEY_CITY_NAME, city.lokasi);
    this._settings.set_string(KEY_CITY_ID, city.id);
  }
}

void Gtk;
void GObject;
