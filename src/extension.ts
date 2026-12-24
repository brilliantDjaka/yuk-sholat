import St from 'gi://St';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';
import type Gio from 'gi://Gio';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import { computePrayerDay, type PrayerDay } from './calculation.js';
import {
  NOTIFY_BEFORE_MINUTES_DEFAULT,
  clampNotifyBeforeMinutes,
  normalizePanelPosition,
  type PanelPosition,
} from './common.js';
import { formatDuration, formatTanggal, labelFor, normalizeLang, type Lang, type PrayerKey } from './i18n.js';
import { normalizeCalcMethod, normalizeMadhab, type CalcMethodId, type MadhabId } from './methods.js';
import { PrayerNotifications, type PrayerNotificationSettings } from './notifications.js';
import { PRAYER_ORDER_KEYS, computeNextPrayer, momentsForDay, type PrayerMoment } from './prayer.js';
import { addDays, datePartsInZone, type CalendarDate } from './timezone.js';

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

interface LocationConfig {
  countryCode: string;
  cityName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  method: CalcMethodId;
  madhab: MadhabId;
}

export default class YukSholatExtension extends Extension {
  private _indicator?: PanelMenu.Button;
  private _label?: St.Label;
  private _menuHeader?: PopupMenu.PopupMenuItem;
  private _headerSeparator?: PopupMenu.PopupSeparatorMenuItem;
  private _prayerRows = new Map<PrayerKey, PopupMenu.PopupMenuItem>();
  private _settings?: Gio.Settings;
  private _notifications?: PrayerNotifications;
  private _signalIds: number[] = [];
  private _timeoutId?: number;

  override enable(): void {
    this._settings = this.getSettings();
    this._notifications = new PrayerNotifications({
      notify: (title, body) => Main.notify(title, body),
      log: (message) => this.getLogger().log(`yuk-sholat: ${message}`),
    });

    this._createIndicator();

    const settings = this._settings;

    const onLocationChanged = (): void => {
      this._notifications?.reset();
      this._refresh();
    };

    for (const key of [
      KEY_COUNTRY,
      KEY_LOCATION_ID,
      KEY_LOCATION_NAME,
      KEY_LATITUDE,
      KEY_LONGITUDE,
      KEY_TIMEZONE,
      KEY_CALC_METHOD,
      KEY_MADHAB,
    ]) {
      this._signalIds.push(settings.connect(`changed::${key}`, onLocationChanged));
    }

    this._signalIds.push(settings.connect(`changed::${KEY_LANGUAGE}`, () => {
      this._refresh();
    }));

    this._signalIds.push(settings.connect(`changed::${KEY_SHOW_CITY}`, () => {
      this._refresh();
    }));
    this._signalIds.push(settings.connect(`changed::${KEY_SHOW_CALENDAR}`, () => {
      this._refresh();
    }));

    this._signalIds.push(settings.connect(`changed::${KEY_PANEL_POSITION}`, () => {
      this._repositionIndicator();
    }));

    const onNotificationSettingsChanged = (): void => {
      this._notifications?.refresh();
    };
    this._signalIds.push(settings.connect(`changed::${KEY_NOTIFY_ON}`, onNotificationSettingsChanged));
    this._signalIds.push(settings.connect(`changed::${KEY_NOTIFY_BEFORE}`, onNotificationSettingsChanged));
    this._signalIds.push(settings.connect(`changed::${KEY_NOTIFY_BEFORE_MINUTES}`, onNotificationSettingsChanged));

    this._refresh();
    this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
      this._refresh();
      return GLib.SOURCE_CONTINUE;
    });

    this.getLogger().log('yuk-sholat: enabled');
  }

  override disable(): void {
    if (this._timeoutId !== undefined) {
      GLib.source_remove(this._timeoutId);
      this._timeoutId = undefined;
    }
    for (const id of this._signalIds) {
      this._settings?.disconnect(id);
    }
    this._signalIds = [];
    this._notifications?.destroy();
    this._notifications = undefined;
    this._settings = undefined;
    this._indicator?.destroy();
    this._indicator = undefined;
    this._label = undefined;
    this._menuHeader = undefined;
    this._headerSeparator = undefined;
    this._prayerRows.clear();
    this.getLogger().log('yuk-sholat: disabled');
  }

  private _getLang(): Lang {
    return normalizeLang(this._settings?.get_string(KEY_LANGUAGE) ?? 'en');
  }

  private _getPanelPosition(): PanelPosition {
    return normalizePanelPosition(this._settings?.get_string(KEY_PANEL_POSITION));
  }

  private _getNotifyBeforeMinutes(): number {
    const raw = this._settings?.get_int(KEY_NOTIFY_BEFORE_MINUTES) ?? NOTIFY_BEFORE_MINUTES_DEFAULT;
    return clampNotifyBeforeMinutes(raw);
  }

  private _notificationSettings(): () => PrayerNotificationSettings {
    return () => ({
      notifyOn: this._settings?.get_boolean(KEY_NOTIFY_ON) ?? false,
      notifyBefore: this._settings?.get_boolean(KEY_NOTIFY_BEFORE) ?? false,
      beforeMinutes: this._getNotifyBeforeMinutes(),
      lang: this._getLang(),
    });
  }

  private _updateNotifications(moments: PrayerMoment[]): void {
    this._notifications?.arm(moments, this._notificationSettings());
  }

  private _disarmNotifications(): void {
    this._notifications?.disarm();
  }

  private _getLocation(): LocationConfig | null {
    const settings = this._settings;
    if (!settings) return null;

    const locationId = settings.get_string(KEY_LOCATION_ID);
    const timezone = settings.get_string(KEY_TIMEZONE);
    if (!locationId || !timezone) return null;

    const cityName = settings.get_string(KEY_LOCATION_NAME);
    return {
      countryCode: settings.get_string(KEY_COUNTRY),
      cityName: cityName || locationId,
      latitude: settings.get_double(KEY_LATITUDE),
      longitude: settings.get_double(KEY_LONGITUDE),
      timezone,
      method: normalizeCalcMethod(settings.get_string(KEY_CALC_METHOD)),
      madhab: normalizeMadhab(settings.get_string(KEY_MADHAB)),
    };
  }

  private _computeDay(location: LocationConfig, date: CalendarDate): PrayerDay | null {
    return computePrayerDay({
      latitude: location.latitude,
      longitude: location.longitude,
      countryCode: location.countryCode,
      method: location.method,
      madhab: location.madhab,
      date,
    });
  }

  private _createIndicator(): void {
    this._indicator = new PanelMenu.Button(0.5, _('Yuk Sholat'), false);
    this._indicator.add_style_class_name('panel-button');

    const box = new St.BoxLayout({ style_class: 'panel-status-menu-box' });
    this._label = new St.Label({
      text: _('Yuk Sholat'),
      y_align: Clutter.ActorAlign.CENTER,
    });
    box.add_child(this._label);
    this._indicator.add_child(box);

    this._buildMenu();

    Main.panel.addToStatusArea('yuk-sholat', this._indicator, 0, this._getPanelPosition());
  }

  private _repositionIndicator(): void {
    if (!this._indicator) return;
    this._indicator.destroy();
    this._indicator = undefined;
    this._label = undefined;
    this._menuHeader = undefined;
    this._headerSeparator = undefined;
    this._prayerRows.clear();

    this._createIndicator();
    this._refresh();
  }

  private _buildMenu(): void {
    if (!this._indicator) return;
    const menu = this._indicator.menu as PopupMenu.PopupMenu;

    this._menuHeader = new PopupMenu.PopupMenuItem('', {
      reactive: false,
      can_focus: false,
      hover: false,
    });
    this._menuHeader.setSensitive(false);
    this._menuHeader.label.set_style('font-weight: bold;');
    menu.addMenuItem(this._menuHeader);

    this._headerSeparator = new PopupMenu.PopupSeparatorMenuItem();
    menu.addMenuItem(this._headerSeparator);

    for (const key of PRAYER_ORDER_KEYS) {
      const label = labelFor(key, this._getLang());
      const row = new PopupMenu.PopupMenuItem(label, {
        reactive: false,
        can_focus: false,
        hover: false,
      });
      row.setSensitive(false);
      row.label.set_text(label);
      this._prayerRows.set(key, row);
      menu.addMenuItem(row);
    }

    menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

    const settingsItem = new PopupMenu.PopupMenuItem(_('Settings'));
    settingsItem.connect('activate', () => {
      this.openPreferences();
    });
    menu.addMenuItem(settingsItem);

    const refreshItem = new PopupMenu.PopupMenuItem(_('Refresh'));
    refreshItem.connect('activate', () => {
      this._refresh();
    });
    menu.addMenuItem(refreshItem);
  }

  private _refresh(): void {
    if (!this._label || !this._menuHeader) return;

    const location = this._getLocation();
    if (!location) {
      this._label.text = _('Yuk Sholat');
      this._menuHeader.label.text = _('No city selected');
      this._menuHeader.visible = true;
      if (this._headerSeparator) this._headerSeparator.visible = true;
      this._clearPrayerTimes();
      this._disarmNotifications();
      return;
    }

    const nowUnix = GLib.DateTime.new_now_local().to_unix();
    const todayDate = datePartsInZone(nowUnix, location.timezone);
    const today = this._computeDay(location, todayDate);
    if (!today) {
      this._showUnavailable(location);
      return;
    }

    const tomorrow = this._computeDay(location, addDays(todayDate, 1));
    this._renderDay(today, tomorrow, location, nowUnix);
  }

  private _renderDay(
    today: PrayerDay,
    tomorrow: PrayerDay | null,
    location: LocationConfig,
    nowUnix: number,
  ): void {
    const lang = this._getLang();
    const moments = momentsForDay(today, lang, location.timezone);
    const next = computeNextPrayer(moments, nowUnix);

    if (next) {
      const countdown = formatDuration(next.secondsUntil, lang);
      this._label!.text = `${next.moment.label} ${countdown}`;
      this._setHeaderText(this._formatHeader(today.tanggal, location.cityName));
      this._updatePrayerRows(moments);
      this._updateNotifications(moments);
      return;
    }

    if (tomorrow) {
      const tomorrowMoments = momentsForDay(tomorrow, lang, location.timezone);
      this._showNextFajr(tomorrow, tomorrowMoments, location, nowUnix);
      return;
    }

    this._showUnavailable(location);
  }

  private _showNextFajr(
    tomorrow: PrayerDay,
    tomorrowMoments: PrayerMoment[],
    location: LocationConfig,
    nowUnix: number,
  ): void {
    const lang = this._getLang();
    const fajr = tomorrowMoments.find((moment) => moment.key === 'subuh');
    if (fajr) {
      const countdown = formatDuration(Math.max(0, fajr.timeUnix - nowUnix), lang);
      this._label!.text = `${fajr.label} ${countdown}`;
      this._setHeaderText(this._formatHeader(tomorrow.tanggal, location.cityName));
    } else {
      this._label!.text = _('Sholat');
      const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
      this._setHeaderText(showCity ? location.cityName : '');
    }
    this._updatePrayerRows(tomorrowMoments);
    this._updateNotifications(tomorrowMoments);
  }

  private _showUnavailable(location: LocationConfig): void {
    this._label!.text = _('Sholat');
    const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
    this._setHeaderText(showCity ? location.cityName : _('Unavailable'));
    this._clearPrayerTimes();
    this._disarmNotifications();
  }

  private _formatHeader(tanggal: string, cityName: string): string {
    const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
    const showCalendar = this._settings?.get_boolean(KEY_SHOW_CALENDAR) ?? true;
    const city = showCity ? cityName : '';
    const date = showCalendar ? formatTanggal(tanggal, this._getLang()) : '';
    if (city && date) return `${city} — ${date}`;
    if (city) return city;
    if (date) return date;
    return '';
  }

  private _setHeaderText(text: string): void {
    if (!this._menuHeader) return;
    this._menuHeader.label.text = text;
    const visible = text !== '';
    this._menuHeader.visible = visible;
    if (this._headerSeparator) this._headerSeparator.visible = visible;
  }

  private _updatePrayerRows(moments: PrayerMoment[]): void {
    for (const [key, row] of this._prayerRows) {
      const moment = moments.find((entry) => entry.key === key);
      if (!moment) continue;
      row.label.text = `${moment.label.padEnd(10)}  ${moment.timeStr}`;
    }
  }

  private _clearPrayerTimes(): void {
    const lang = this._getLang();
    for (const [key, row] of this._prayerRows) {
      const label = labelFor(key, lang);
      row.label.text = label;
    }
  }
}
