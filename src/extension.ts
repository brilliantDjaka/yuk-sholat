import St from 'gi://St';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';
import type Gio from 'gi://Gio';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import { SholatClient, SholatError, type JadwalEntry, type JadwalData } from './api/sholat.js';
import { SoupHttpBackend } from './api/soup-backend.js';
import {
  NOTIFY_BEFORE_MINUTES_DEFAULT,
  clampNotifyBeforeMinutes,
  normalizePanelPosition,
  type PanelPosition,
} from './common.js';
import { formatDuration, formatTanggal, labelFor, normalizeLang, type Lang, type PrayerKey } from './i18n.js';
import { PrayerNotifications, type PrayerNotificationSettings } from './notifications.js';
import { PRAYER_ORDER_KEYS, computeNextPrayer, parseMoments, type LocalDay, type PrayerMoment } from './prayer.js';

const _ = (s: string): string => s;

const KEY_CITY_ID = 'city-id';
const KEY_CITY_NAME = 'city-name';
const KEY_LANGUAGE = 'language';
const KEY_SHOW_CITY = 'show-city';
const KEY_SHOW_CALENDAR = 'show-calendar';
const KEY_PANEL_POSITION = 'panel-position';
const KEY_NOTIFY_ON = 'notify-on-prayer';
const KEY_NOTIFY_BEFORE = 'notify-before-prayer';
const KEY_NOTIFY_BEFORE_MINUTES = 'notify-before-prayer-minutes';

function localDayFor(date: GLib.DateTime): LocalDay {
  return {
    unixAt(hours: number, minutes: number): number {
      return GLib.DateTime.new_local(date.get_year(), date.get_month(), date.get_day_of_month(), hours, minutes, 0).to_unix();
    },
  };
}

export default class YukSholatExtension extends Extension {
  private _indicator?: PanelMenu.Button;
  private _label?: St.Label;
  private _menuHeader?: PopupMenu.PopupMenuItem;
  private _headerSeparator?: PopupMenu.PopupSeparatorMenuItem;
  private _prayerRows = new Map<PrayerKey, PopupMenu.PopupMenuItem>();
  private _settings?: Gio.Settings;
  private _client?: SholatClient;
  private _notifications?: PrayerNotifications;
  private _signalIds: number[] = [];
  private _timeoutId?: number;
  private _retryTimeoutId?: number;
  private _tomorrowRetryId?: number;
  private _tomorrowRetryCount = 0;
  private _jadwal?: JadwalData;
  private _fetchingTomorrowKey?: string;
  private _lastCityId?: string;
  private _lastFetchDate?: string;

  override enable(): void {
    this._settings = this.getSettings();
    this._client = new SholatClient(new SoupHttpBackend());
    this._notifications = new PrayerNotifications({
      notify: (title, body) => Main.notify(title, body),
      log: (message) => this.getLogger().log(`yuk-sholat: ${message}`),
    });

    this._createIndicator();

    const settings = this._settings;

    this._signalIds.push(settings.connect(`changed::${KEY_CITY_ID}`, () => {
      this._lastFetchDate = undefined;
      this._fetchingTomorrowKey = undefined;
      this._tomorrowRetryCount = 0;
      this._notifications?.reset();
      this._cancelTomorrowRetry();
      this._optimisticCityUpdate();
      this._refresh();
    }));

    this._signalIds.push(settings.connect(`changed::${KEY_LANGUAGE}`, () => {
      if (this._jadwal && this._lastCityId) {
        const cityName = this._settings?.get_string(KEY_CITY_NAME) ?? '';
        this._updateDisplay(this._jadwal, GLib.DateTime.new_now_local(), cityName);
      } else {
        this._clearPrayerTimes();
      }
    }));

    const onDisplaySettingsChanged = (): void => {
      this._rerenderHeader();
    };
    this._signalIds.push(settings.connect(`changed::${KEY_SHOW_CITY}`, onDisplaySettingsChanged));
    this._signalIds.push(settings.connect(`changed::${KEY_SHOW_CALENDAR}`, onDisplaySettingsChanged));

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
    if (this._retryTimeoutId !== undefined) {
      GLib.source_remove(this._retryTimeoutId);
      this._retryTimeoutId = undefined;
    }
    this._cancelTomorrowRetry();
    for (const id of this._signalIds) {
      this._settings?.disconnect(id);
    }
    this._signalIds = [];
    this._notifications?.destroy();
    this._notifications = undefined;
    this._client = undefined;
    this._settings = undefined;
    this._indicator?.destroy();
    this._indicator = undefined;
    this._label = undefined;
    this._menuHeader = undefined;
    this._headerSeparator = undefined;
    this._prayerRows.clear();
    this._jadwal = undefined;
    this._lastCityId = undefined;
    this._lastFetchDate = undefined;
    this._fetchingTomorrowKey = undefined;
    this._tomorrowRetryCount = 0;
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

    if (this._jadwal && this._lastCityId) {
      const cityName = this._settings?.get_string(KEY_CITY_NAME) ?? '';
      this._updateDisplay(this._jadwal, GLib.DateTime.new_now_local(), cityName);
    } else {
      this._refresh();
    }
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
      if (this._retryTimeoutId !== undefined) {
        GLib.source_remove(this._retryTimeoutId);
        this._retryTimeoutId = undefined;
      }
      this._lastFetchDate = undefined;
      this._refresh();
    });
    menu.addMenuItem(refreshItem);
  }

  private _optimisticCityUpdate(): void {
    const cityName = this._settings?.get_string(KEY_CITY_NAME) ?? '';
    const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
    if (showCity && cityName) {
      this._setHeaderText(cityName);
      this._clearPrayerTimes();
    }
  }

  private _refresh(): void {
    const client = this._client;
    if (!client) return;

    const cityId = this._settings?.get_string(KEY_CITY_ID) ?? '';
    const cityName = this._settings?.get_string(KEY_CITY_NAME) ?? '';

    if (!cityId) {
      this._label!.text = _('Yuk Sholat');
      this._menuHeader!.label.text = _('No city selected');
      this._menuHeader!.visible = true;
      if (this._headerSeparator) this._headerSeparator.visible = true;
      this._clearPrayerTimes();
      this._disarmNotifications();
      return;
    }

    const now = GLib.DateTime.new_now_local();
    const today = now.format('%Y-%m-%d') ?? '';

    if (this._jadwal && this._lastCityId === cityId && this._lastFetchDate === today) {
      this._updateDisplay(this._jadwal, now, cityName);
      return;
    }

    client
      .getJadwalToday(cityId)
      .then((jadwal) => {
        if (!this._client) return;
        this._jadwal = jadwal;
        this._lastCityId = cityId;
        this._lastFetchDate = today;
        this._updateDisplay(jadwal, GLib.DateTime.new_now_local(), cityName);
      })
      .catch((err: unknown) => {
        if (!this._client) return;
        const message = err instanceof Error ? err.message : String(err);
        this.getLogger().error(`yuk-sholat: refresh failed: ${message}`);

        const isRetryable =
          err instanceof SholatError
            ? err.status === 0 || err.status === 429 || err.status >= 500
            : true;

        const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
        if (isRetryable) {
          this._label!.text = _('Sholat');
          this._setHeaderText(showCity ? cityName || _('Retrying…') : _('Retrying…'));
          this._clearPrayerTimes();
          this._disarmNotifications();
          this._scheduleRetry();
          return;
        }

        this._label!.text = _('Sholat');
        this._setHeaderText(showCity ? cityName || _('Error') : _('Error'));
        this._clearPrayerTimes();
        this._disarmNotifications();
      });
  }

  private _scheduleRetry(): void {
    if (this._retryTimeoutId !== undefined) {
      GLib.source_remove(this._retryTimeoutId);
    }
    this._retryTimeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
      this._retryTimeoutId = undefined;
      this._lastFetchDate = undefined;
      this._refresh();
      return GLib.SOURCE_REMOVE;
    });
  }

  private _updateDisplay(jadwal: JadwalData, now: GLib.DateTime, cityName: string): void {
    const dateKey = now.format('%Y-%m-%d') ?? '';
    const entry = jadwal.jadwal[dateKey];
    if (!entry) {
      this._label!.text = _('Sholat');
      const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
      this._setHeaderText(showCity ? cityName || jadwal.kabko : '');
      this._clearPrayerTimes();
      this._disarmNotifications();
      return;
    }

    const lang = this._getLang();
    const moments = parseMoments(entry, localDayFor(now), lang);
    const next = computeNextPrayer(moments, now.to_unix());

    if (next) {
      const countdown = formatDuration(next.secondsUntil, lang);
      this._label!.text = `${next.moment.label} ${countdown}`;
      this._setHeaderText(this._formatHeader(entry, cityName || jadwal.kabko));
      this._updatePrayerRows(moments);
      this._updateNotifications(moments);
      return;
    }

    const tomorrow = now.add_days(1);
    const tomorrowKey = tomorrow?.format('%Y-%m-%d') ?? '';
    const tomorrowEntry = jadwal.jadwal[tomorrowKey];
    if (tomorrowEntry) {
      // `tomorrow` is non-null whenever `tomorrowKey` resolved an entry.
      this._showNextFajr(tomorrowEntry, tomorrow!, cityName || jadwal.kabko);
      return;
    }

    if (this._fetchingTomorrowKey === tomorrowKey) return;
    this._fetchTomorrow(cityName || jadwal.kabko, tomorrowKey);
  }

  private _showNextFajr(tomorrowEntry: JadwalEntry, tomorrow: GLib.DateTime, cityName: string): void {
    const lang = this._getLang();
    const tomorrowMoments = parseMoments(tomorrowEntry, localDayFor(tomorrow), lang);
    const fajr = tomorrowMoments.find((m) => m.key === 'subuh');
    if (fajr) {
      const countdown = formatDuration(fajr.timeUnix - GLib.DateTime.new_now_local().to_unix(), lang);
      this._label!.text = `${fajr.label} ${countdown}`;
      this._setHeaderText(this._formatHeader(tomorrowEntry, cityName));
    } else {
      this._label!.text = _('Sholat');
      const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
      this._setHeaderText(showCity ? cityName : '');
    }
    this._updatePrayerRows(tomorrowMoments);
    this._updateNotifications(tomorrowMoments);
  }

  private _fetchTomorrow(cityName: string, tomorrowKey: string): void {
    const client = this._client;
    if (!client) return;

    this._fetchingTomorrowKey = tomorrowKey;
    const cityId = this._settings?.get_string(KEY_CITY_ID) ?? '';
    client
      .getJadwalByDate(cityId, tomorrowKey)
      .then((jadwal) => {
        if (!this._client) return;
        this._fetchingTomorrowKey = undefined;
        this._tomorrowRetryCount = 0;
        this._cancelTomorrowRetry();
        const entry = jadwal.jadwal[tomorrowKey];
        if (entry) {
          if (this._jadwal) {
            this._jadwal.jadwal[tomorrowKey] = entry;
          }
          const [y, m, d] = tomorrowKey.split('-').map(Number);
          const tomorrow = GLib.DateTime.new_local(y, m, d, 0, 0, 0);
          this._showNextFajr(entry, tomorrow, cityName);
        } else {
          this._label!.text = _('Sholat');
          const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
          this._setHeaderText(showCity ? cityName : '');
        }
      })
      .catch((err: unknown) => {
        this._fetchingTomorrowKey = undefined;
        const message = err instanceof Error ? err.message : String(err);
        this.getLogger().error(`yuk-sholat: tomorrow fetch failed: ${message}`);
        if (this._client) {
          this._scheduleTomorrowRetry(cityName, tomorrowKey);
        }
      });
  }

  private _cancelTomorrowRetry(): void {
    if (this._tomorrowRetryId !== undefined) {
      GLib.source_remove(this._tomorrowRetryId);
      this._tomorrowRetryId = undefined;
    }
  }

  private _scheduleTomorrowRetry(cityName: string, tomorrowKey: string): void {
    this._cancelTomorrowRetry();
    this._tomorrowRetryCount += 1;
    const delay = Math.min(60, 10 * this._tomorrowRetryCount);
    this._tomorrowRetryId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, delay, () => {
      this._tomorrowRetryId = undefined;
      if (this._fetchingTomorrowKey === tomorrowKey) return GLib.SOURCE_REMOVE;
      const stillTomorrow = GLib.DateTime.new_now_local().add_days(1)?.format('%Y-%m-%d') === tomorrowKey;
      if (!stillTomorrow) {
        this._refresh();
        return GLib.SOURCE_REMOVE;
      }
      this._fetchTomorrow(cityName, tomorrowKey);
      return GLib.SOURCE_REMOVE;
    });
  }

  private _formatHeader(entry: JadwalEntry, cityName: string): string {
    const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
    const showCalendar = this._settings?.get_boolean(KEY_SHOW_CALENDAR) ?? true;
    const city = showCity ? cityName : '';
    const date = showCalendar ? formatTanggal(entry.tanggal, this._getLang()) : '';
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

  private _rerenderHeader(): void {
    if (!this._menuHeader) return;
    if (this._jadwal) {
      const cityName = this._settings?.get_string(KEY_CITY_NAME) ?? '';
      this._updateDisplay(this._jadwal, GLib.DateTime.new_now_local(), cityName);
      return;
    }
    const cityId = this._settings?.get_string(KEY_CITY_ID) ?? '';
    if (!cityId) {
      this._menuHeader.label.text = _('No city selected');
      this._menuHeader.visible = true;
      if (this._headerSeparator) this._headerSeparator.visible = true;
      return;
    }
    const cityName = this._settings?.get_string(KEY_CITY_NAME) ?? '';
    const showCity = this._settings?.get_boolean(KEY_SHOW_CITY) ?? true;
    const current = this._menuHeader.label.text;
    if (current === _('Retrying…') || current === _('Error')) {
      this._menuHeader.visible = true;
      if (this._headerSeparator) this._headerSeparator.visible = true;
      return;
    }
    this._setHeaderText(showCity ? cityName : '');
  }

  private _updatePrayerRows(moments: PrayerMoment[]): void {
    for (const [key, row] of this._prayerRows) {
      const moment = moments.find((m) => m.key === key);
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
