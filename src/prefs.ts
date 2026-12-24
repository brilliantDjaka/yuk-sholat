import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
  getCityById,
  getCountries,
  getCountryName,
  parseCityDataset,
  searchCities,
  type CityDataset,
  type CityInfo,
  type CountryInfo,
} from './cities.js';
import {
  NOTIFY_BEFORE_MINUTES_MAX,
  NOTIFY_BEFORE_MINUTES_MIN,
  PANEL_POSITIONS,
  normalizePanelPosition,
} from './common.js';
import { normalizeLang, type Lang } from './i18n.js';
import {
  MADHAB_CHOICES,
  METHOD_CHOICES,
  madhabLabel,
  methodLabel,
  normalizeCalcMethod,
  normalizeMadhab,
  resolveMadhab,
  resolveMethod,
} from './methods.js';

const _ = (s: string): string => s;

const KEY_COUNTRY = 'country-code';
const KEY_LOCATION_ID = 'location-id';
const KEY_LOCATION_NAME = 'location-name';
const KEY_LATITUDE = 'latitude';
const KEY_LONGITUDE = 'longitude';
const KEY_TIMEZONE = 'timezone';
const KEY_CALC_METHOD = 'calc-method';
const KEY_MADHAB = 'madhab';
const KEY_LANGUAGE = 'language';
const KEY_SHOW_CITY = 'show-city';
const KEY_SHOW_CALENDAR = 'show-calendar';
const KEY_PANEL_POSITION = 'panel-position';
const KEY_NOTIFY_ON = 'notify-on-prayer';
const KEY_NOTIFY_BEFORE = 'notify-before-prayer';
const KEY_NOTIFY_BEFORE_MINUTES = 'notify-before-prayer-minutes';

export default class YukSholatPreferences extends ExtensionPreferences {
  private _settings?: Gio.Settings;
  private _dataset?: CityDataset;

  override fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    this._settings = this.getSettings();
    this._dataset = this._loadDataset();

    const settings = this._settings;
    const dataset = this._dataset;

    const page = new Adw.PreferencesPage({
      title: _('Yuk Sholat'),
      icon_name: 'preferences-system-symbolic',
    });

    const locationGroup = new Adw.PreferencesGroup({
      title: _('Location'),
      description: _('City data from GeoNames (CC BY 4.0).'),
    });

    const countryRow = new Adw.ActionRow({ title: _('Country') });
    const countryButton = Gtk.Button.new_with_label(_('Choose…'));
    countryButton.set_valign(Gtk.Align.CENTER);
    countryButton.sensitive = Boolean(dataset);
    countryRow.add_suffix(countryButton);
    countryRow.set_activatable_widget(countryButton);
    locationGroup.add(countryRow);

    const cityRow = new Adw.ActionRow({ title: _('City') });
    const cityButton = Gtk.Button.new_with_label(_('Choose…'));
    cityButton.set_valign(Gtk.Align.CENTER);
    cityRow.add_suffix(cityButton);
    cityRow.set_activatable_widget(cityButton);
    locationGroup.add(cityRow);

    const langRow = new Adw.ComboRow({
      title: _('Language'),
      subtitle: _('Prayer names and date format'),
      model: new Gtk.StringList({ strings: ['English', 'Indonesia'] }),
    });
    const current = normalizeLang(settings.get_string(KEY_LANGUAGE));
    langRow.set_selected(current === 'id' ? 1 : 0);
    langRow.connect('notify::selected', () => {
      const next: Lang = langRow.selected === 1 ? 'id' : 'en';
      settings.set_string(KEY_LANGUAGE, next);
    });
    locationGroup.add(langRow);

    page.add(locationGroup);

    const calculationGroup = new Adw.PreferencesGroup({ title: _('Calculation') });

    const methodRow = new Adw.ComboRow({
      title: _('Calculation method'),
      model: new Gtk.StringList({ strings: METHOD_CHOICES.map((choice) => choice.label) }),
    });
    calculationGroup.add(methodRow);

    const madhabRow = new Adw.ComboRow({
      title: _('Madhab (Asr)'),
      model: new Gtk.StringList({ strings: MADHAB_CHOICES.map((choice) => choice.label) }),
    });
    calculationGroup.add(madhabRow);

    page.add(calculationGroup);

    const updateCalcSubtitles = (): void => {
      const countryCode = settings.get_string(KEY_COUNTRY);
      const method = normalizeCalcMethod(settings.get_string(KEY_CALC_METHOD));
      const madhab = normalizeMadhab(settings.get_string(KEY_MADHAB));
      const resolvedMethod = resolveMethod(countryCode, method);
      const resolvedMadhab = resolveMadhab(countryCode, madhab);

      if (method === 'auto') {
        const suffix = countryCode ? methodLabel(resolvedMethod) : _('MWL default');
        methodRow.subtitle = `${_('Auto')}: ${suffix}`;
      } else {
        methodRow.subtitle = methodLabel(resolvedMethod);
      }

      if (madhab === 'auto') {
        madhabRow.subtitle = `${_('Auto')}: ${madhabLabel(resolvedMadhab)}`;
      } else {
        madhabRow.subtitle = madhabLabel(resolvedMadhab);
      }
    };

    const syncMethodRow = (): void => {
      const method = normalizeCalcMethod(settings.get_string(KEY_CALC_METHOD));
      const index = METHOD_CHOICES.findIndex((choice) => choice.id === method);
      if (index >= 0 && methodRow.selected !== index) methodRow.set_selected(index);
      updateCalcSubtitles();
    };

    const syncMadhabRow = (): void => {
      const madhab = normalizeMadhab(settings.get_string(KEY_MADHAB));
      const index = MADHAB_CHOICES.findIndex((choice) => choice.id === madhab);
      if (index >= 0 && madhabRow.selected !== index) madhabRow.set_selected(index);
      updateCalcSubtitles();
    };

    const syncLocationRows = (): void => {
      const countryCode = settings.get_string(KEY_COUNTRY);
      const cityId = settings.get_string(KEY_LOCATION_ID);
      const cityName = settings.get_string(KEY_LOCATION_NAME);
      const lang = normalizeLang(settings.get_string(KEY_LANGUAGE));

      if (countryCode && dataset) {
        countryRow.subtitle = getCountryName(dataset, countryCode, lang);
      } else if (countryCode) {
        countryRow.subtitle = countryCode;
      } else {
        countryRow.subtitle = _('No country selected');
      }

      if (cityId) {
        const city = dataset ? getCityById(dataset, countryCode, cityId) : null;
        if (city) {
          cityRow.subtitle = city.regionName ? `${city.name}, ${city.regionName}` : city.name;
        } else {
          cityRow.subtitle = cityName || cityId;
        }
      } else {
        cityRow.subtitle = _('No city selected');
      }

      countryButton.sensitive = Boolean(dataset);
      cityButton.sensitive = Boolean(dataset && countryCode);
      updateCalcSubtitles();
    };

    methodRow.connect('notify::selected', () => {
      const choice = METHOD_CHOICES[methodRow.selected];
      if (!choice) return;
      if (normalizeCalcMethod(settings.get_string(KEY_CALC_METHOD)) !== choice.id) {
        settings.set_string(KEY_CALC_METHOD, choice.id);
      }
      updateCalcSubtitles();
    });

    madhabRow.connect('notify::selected', () => {
      const choice = MADHAB_CHOICES[madhabRow.selected];
      if (!choice) return;
      if (normalizeMadhab(settings.get_string(KEY_MADHAB)) !== choice.id) {
        settings.set_string(KEY_MADHAB, choice.id);
      }
      updateCalcSubtitles();
    });

    countryButton.connect('clicked', () => {
      this._openCountryDialog(window, () => syncLocationRows());
    });

    cityButton.connect('clicked', () => {
      this._openCityDialog(window, () => syncLocationRows());
    });

    syncMethodRow();
    syncMadhabRow();
    syncLocationRows();

    const displayGroup = new Adw.PreferencesGroup({ title: _('Display') });

    const showCityRow = new Adw.SwitchRow({
      title: _('Show city'),
      subtitle: _('Show the city name in the menu header'),
      active: settings.get_boolean(KEY_SHOW_CITY),
    });
    showCityRow.connect('notify::active', () => {
      settings.set_boolean(KEY_SHOW_CITY, showCityRow.active);
    });
    displayGroup.add(showCityRow);

    const showCalendarRow = new Adw.SwitchRow({
      title: _('Show calendar'),
      subtitle: _('Show the date in the menu header'),
      active: settings.get_boolean(KEY_SHOW_CALENDAR),
    });
    showCalendarRow.connect('notify::active', () => {
      settings.set_boolean(KEY_SHOW_CALENDAR, showCalendarRow.active);
    });
    displayGroup.add(showCalendarRow);

    const positionRow = new Adw.ComboRow({
      title: _('Status bar position'),
      subtitle: _('Where to place the indicator in the top bar'),
      model: new Gtk.StringList({ strings: ['Left', 'Center', 'Right'] }),
    });
    const currentPosition = normalizePanelPosition(settings.get_string(KEY_PANEL_POSITION));
    positionRow.set_selected(PANEL_POSITIONS.indexOf(currentPosition));
    positionRow.connect('notify::selected', () => {
      const next = PANEL_POSITIONS[positionRow.selected];
      settings.set_string(KEY_PANEL_POSITION, next);
    });
    displayGroup.add(positionRow);

    page.add(displayGroup);

    const notifyGroup = new Adw.PreferencesGroup({ title: _('Notifications') });

    const notifyOnRow = new Adw.SwitchRow({
      title: _('Notify at prayer time'),
      subtitle: _('Show a notification when each prayer time arrives'),
      active: settings.get_boolean(KEY_NOTIFY_ON),
    });
    notifyOnRow.connect('notify::active', () => {
      settings.set_boolean(KEY_NOTIFY_ON, notifyOnRow.active);
    });
    notifyGroup.add(notifyOnRow);

    const notifyBeforeRow = new Adw.SwitchRow({
      title: _('Notify before prayer time'),
      subtitle: _('Show a notification before each prayer time'),
      active: settings.get_boolean(KEY_NOTIFY_BEFORE),
    });

    const notifyBeforeAdjustment = new Gtk.Adjustment({
      lower: NOTIFY_BEFORE_MINUTES_MIN,
      upper: NOTIFY_BEFORE_MINUTES_MAX,
      value: settings.get_int(KEY_NOTIFY_BEFORE_MINUTES),
      step_increment: 1,
      page_increment: 5,
    });
    notifyBeforeAdjustment.connect('value-changed', () => {
      settings.set_int(KEY_NOTIFY_BEFORE_MINUTES, Math.round(notifyBeforeAdjustment.value));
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
      settings.set_boolean(KEY_NOTIFY_BEFORE, notifyBeforeRow.active);
      notifyBeforeMinutesRow.visible = notifyBeforeRow.active;
    });
    notifyGroup.add(notifyBeforeRow);
    notifyGroup.add(notifyBeforeMinutesRow);

    page.add(notifyGroup);
    window.add(page);

    settings.connect(`changed::${KEY_SHOW_CITY}`, () => {
      const active = settings.get_boolean(KEY_SHOW_CITY);
      if (showCityRow.active !== active) showCityRow.active = active;
    });

    settings.connect(`changed::${KEY_SHOW_CALENDAR}`, () => {
      const active = settings.get_boolean(KEY_SHOW_CALENDAR);
      if (showCalendarRow.active !== active) showCalendarRow.active = active;
    });

    settings.connect(`changed::${KEY_PANEL_POSITION}`, () => {
      const pos = normalizePanelPosition(settings.get_string(KEY_PANEL_POSITION));
      const idx = PANEL_POSITIONS.indexOf(pos);
      if (positionRow.selected !== idx) positionRow.set_selected(idx);
    });

    settings.connect(`changed::${KEY_NOTIFY_ON}`, () => {
      const active = settings.get_boolean(KEY_NOTIFY_ON);
      if (notifyOnRow.active !== active) notifyOnRow.active = active;
    });

    settings.connect(`changed::${KEY_NOTIFY_BEFORE}`, () => {
      const active = settings.get_boolean(KEY_NOTIFY_BEFORE);
      if (notifyBeforeRow.active !== active) {
        notifyBeforeRow.active = active;
        notifyBeforeMinutesRow.visible = active;
      }
    });

    settings.connect(`changed::${KEY_NOTIFY_BEFORE_MINUTES}`, () => {
      const value = settings.get_int(KEY_NOTIFY_BEFORE_MINUTES);
      if (notifyBeforeAdjustment.value !== value) notifyBeforeAdjustment.value = value;
    });

    for (const key of [
      KEY_COUNTRY,
      KEY_LOCATION_ID,
      KEY_LOCATION_NAME,
      KEY_LATITUDE,
      KEY_LONGITUDE,
      KEY_TIMEZONE,
    ]) {
      settings.connect(`changed::${key}`, syncLocationRows);
    }

    settings.connect(`changed::${KEY_CALC_METHOD}`, syncMethodRow);
    settings.connect(`changed::${KEY_MADHAB}`, syncMadhabRow);

    settings.connect(`changed::${KEY_LANGUAGE}`, () => {
      const lang = normalizeLang(settings.get_string(KEY_LANGUAGE));
      langRow.set_selected(lang === 'id' ? 1 : 0);
      syncLocationRows();
    });

    return Promise.resolve();
  }

  private _loadDataset(): CityDataset | undefined {
    try {
      const filePath = GLib.build_filenamev([this.path, 'cities.json']);
      const [ok, contents] = GLib.file_get_contents(filePath);
      if (!ok) {
        this.getLogger().error(`yuk-sholat: could not read city data at ${filePath}`);
        return undefined;
      }
      return parseCityDataset(new TextDecoder().decode(contents));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.getLogger().error(`yuk-sholat: failed to load city data: ${message}`);
      return undefined;
    }
  }

  private _openCountryDialog(parent: Gtk.Window, onSelected: () => void): void {
    const dataset = this._dataset;
    const settings = this._settings;
    if (!dataset || !settings) return;

    const dialog = new Adw.PreferencesWindow({
      title: _('Choose Country'),
      transient_for: parent,
      modal: true,
      default_width: 420,
      default_height: 560,
      destroy_with_parent: true,
    });

    const page = new Adw.PreferencesPage({ title: _('Choose Country') });
    const searchGroup = new Adw.PreferencesGroup({
      title: _('Search'),
      description: _('Choose a country, then pick a city from that country.'),
    });

    const entryRow = new Adw.EntryRow({
      title: _('Country name'),
      show_apply_button: true,
    });
    searchGroup.add(entryRow);
    page.add(searchGroup);

    const resultsGroup = new Adw.PreferencesGroup({ title: _('Countries') });
    const resultsList = new Gtk.ListBox({
      selection_mode: Gtk.SelectionMode.SINGLE,
      css_classes: ['boxed-list'],
    });
    resultsGroup.add(resultsList);
    page.add(resultsGroup);

    const statusRow = new Adw.ActionRow({ title: _('Choose a country.') });
    resultsList.append(statusRow);

    const rowCountry = new WeakMap<Gtk.ListBoxRow, CountryInfo>();
    let countries: CountryInfo[] = [];
    const lang = normalizeLang(settings.get_string(KEY_LANGUAGE));

    const render = (query: string): void => {
      this._clearRows(resultsList, statusRow);
      const needle = query.trim().toLowerCase();
      const filtered = needle
        ? countries.filter((country) => {
            const name = lang === 'id' ? country.nameId || country.nameEn : country.nameEn || country.nameId;
            return name.toLowerCase().includes(needle) || country.code.toLowerCase() === needle;
          })
        : countries;

      if (filtered.length === 0) {
        statusRow.title = _('No countries found.');
        return;
      }

      statusRow.title = _('%d country/countries').replace('%d', String(filtered.length));
      for (const country of filtered) {
        const name = lang === 'id' ? country.nameId || country.nameEn : country.nameEn || country.nameId;
        const row = new Adw.ActionRow({ title: name, subtitle: country.code });
        row.activatable = true;
        rowCountry.set(row, country);
        resultsList.append(row);
      }
    };

    resultsList.connect('row-activated', (_list: Gtk.ListBox, row: Gtk.ListBoxRow) => {
      if (row === statusRow) return;
      const country = rowCountry.get(row);
      if (!country) return;
      this._saveCountry(country.code);
      onSelected();
      dialog.close();
    });

    entryRow.connect('changed', () => render(entryRow.get_text()));
    entryRow.connect('apply', () => render(entryRow.get_text()));

    countries = getCountries(dataset, lang);
    render('');

    dialog.add(page);
    dialog.present();
  }

  private _openCityDialog(parent: Gtk.Window, onSelected: () => void): void {
    const dataset = this._dataset;
    const settings = this._settings;
    if (!dataset || !settings) return;

    const countryCode = settings.get_string(KEY_COUNTRY);
    if (!countryCode) return;

    const lang = normalizeLang(settings.get_string(KEY_LANGUAGE));
    const countryName = getCountryName(dataset, countryCode, lang);

    const dialog = new Adw.PreferencesWindow({
      title: `${_('Choose City')} — ${countryName}`,
      transient_for: parent,
      modal: true,
      default_width: 420,
      default_height: 560,
      destroy_with_parent: true,
    });

    const page = new Adw.PreferencesPage({ title: _('Choose City') });
    const searchGroup = new Adw.PreferencesGroup({
      title: _('Search'),
      description: _('Type a city name to filter the list.'),
    });

    const entryRow = new Adw.EntryRow({
      title: _('City name'),
      show_apply_button: true,
    });
    searchGroup.add(entryRow);
    page.add(searchGroup);

    const resultsGroup = new Adw.PreferencesGroup({ title: _('Cities') });
    const resultsList = new Gtk.ListBox({
      selection_mode: Gtk.SelectionMode.SINGLE,
      css_classes: ['boxed-list'],
    });
    resultsGroup.add(resultsList);
    page.add(resultsGroup);

    const statusRow = new Adw.ActionRow({ title: _('Choose a city.') });
    resultsList.append(statusRow);

    const rowCity = new WeakMap<Gtk.ListBoxRow, CityInfo>();

    const render = (query: string): void => {
      this._clearRows(resultsList, statusRow);
      const cities = searchCities(dataset, countryCode, query, 100);
      if (cities.length === 0) {
        statusRow.title = _('No cities found.');
        return;
      }

      statusRow.title = query.trim()
        ? _('%d result(s)').replace('%d', String(cities.length))
        : _('Largest cities — type to search.');

      for (const city of cities) {
        const subtitle = city.regionName || countryName;
        const row = new Adw.ActionRow({ title: city.name, subtitle });
        row.activatable = true;
        rowCity.set(row, city);
        resultsList.append(row);
      }
    };

    resultsList.connect('row-activated', (_list: Gtk.ListBox, row: Gtk.ListBoxRow) => {
      if (row === statusRow) return;
      const city = rowCity.get(row);
      if (!city) return;
      this._saveCity(countryCode, city);
      onSelected();
      dialog.close();
    });

    entryRow.connect('changed', () => render(entryRow.get_text()));
    entryRow.connect('apply', () => render(entryRow.get_text()));

    render('');

    dialog.add(page);
    dialog.present();
  }

  private _saveCountry(countryCode: string): void {
    const settings = this._settings;
    if (!settings) return;
    settings.delay();
    try {
      settings.set_string(KEY_COUNTRY, countryCode);
      settings.set_string(KEY_LOCATION_ID, '');
      settings.set_string(KEY_LOCATION_NAME, '');
      settings.set_double(KEY_LATITUDE, 0);
      settings.set_double(KEY_LONGITUDE, 0);
      settings.set_string(KEY_TIMEZONE, '');
    } finally {
      settings.apply();
    }
  }

  private _saveCity(countryCode: string, city: CityInfo): void {
    const settings = this._settings;
    if (!settings) return;
    settings.delay();
    try {
      settings.set_string(KEY_COUNTRY, countryCode);
      settings.set_string(KEY_LOCATION_ID, city.id);
      settings.set_string(KEY_LOCATION_NAME, city.name);
      settings.set_double(KEY_LATITUDE, city.latitude);
      settings.set_double(KEY_LONGITUDE, city.longitude);
      settings.set_string(KEY_TIMEZONE, city.timezone);
    } finally {
      settings.apply();
    }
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
}
