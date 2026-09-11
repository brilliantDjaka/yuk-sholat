import St from 'gi://St';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import { SholatClient, SholatError, type JadwalEntry, type JadwalData } from './api/sholat.js';
import { SoupHttpBackend } from './api/soup-backend.js';
import { normalizeLang, labelFor, formatTanggal, formatDuration, notificationBody, type Lang, type PrayerKey, type NotificationKind } from './i18n.js';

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
const NOTIFY_BEFORE_MINUTES_DEFAULT = 10;

type PanelPosition = 'left' | 'center' | 'right';

function normalizePanelPosition(value: string | undefined): PanelPosition {
  if (value === 'left' || value === 'center' || value === 'right') return value;
  return 'right';
}

const PRAYER_ORDER_KEYS: readonly PrayerKey[] = [
  'imsak',
  'subuh',
  'terbit',
  'dhuha',
  'dzuhur',
  'ashar',
  'maghrib',
  'isya',
] as const;

interface PrayerMoment {
  key: PrayerKey;
  label: string;
  time: GLib.DateTime;
  timeStr: string;
}

export default class YukSholatExtension extends Extension {
  private _indicator?: PanelMenu.Button;
  private _label?: St.Label;
  private _menuHeader?: PopupMenu.PopupMenuItem;
  private _headerSeparator?: PopupMenu.PopupSeparatorMenuItem;
  private _prayerRows = new Map<PrayerKey, PopupMenu.PopupMenuItem>();
  private _settings?: Gio.Settings;
  private _client = new SholatClient(new SoupHttpBackend());
  private _timeoutId?: number;
  private _retryTimeoutId?: number;
  private _settingsSignalId?: number;
  private _languageSignalId?: number;
  private _showCitySignalId?: number;
  private _showCalendarSignalId?: number;
  private _panelPositionSignalId?: number;
  private _notifyOnSignalId?: number;
  private _notifyBeforeSignalId?: number;
  private _notifyBeforeMinutesSignalId?: number;
  private _notificationTimeoutId?: number;
  private _notified = new Set<string>();
  private _notifiedDateKey?: string;
  private _lastMoments: PrayerMoment[] = [];
  private _jadwal?: JadwalData;
  private _fetchingTomorrowKey?: string;
  private _tomorrowRetryId?: number;
  private _tomorrowRetryCount = 0;
  private _lastCityId?: string;
  private _lastFetchDate?: string;

  override enable(): void {
    this._settings = this.getSettings(SCHEMA_ID);

    this._createIndicator();

    this._settingsSignalId = this._settings.connect(`changed::${KEY_CITY_ID}`, () => {
      this._lastFetchDate = undefined;
      this._fetchingTomorrowKey = undefined;
      this._tomorrowRetryCount = 0;
      this._notified.clear();
      this._notifiedDateKey = undefined;
      if (this._tomorrowRetryId !== undefined) {
        GLib.source_remove(this._tomorrowRetryId);
        this._tomorrowRetryId = undefined;
      }
      this._optimisticCityUpdate();
      this._refresh();
    });

    this._languageSignalId = this._settings.connect(`changed::${KEY_LANGUAGE}`, () => {
      if (this._jadwal && this._lastCityId) {
        const cityName = this._settings?.get_string(KEY_CITY_NAME) ?? '';
        this._updateDisplay(this._jadwal, GLib.DateTime.new_now_local(), cityName);
      } else {
        this._clearPrayerTimes();
      }
    });

    this._showCitySignalId = this._settings.connect(`changed::${KEY_SHOW_CITY}`, () => {
      this._rerenderHeader();
    });
    this._showCalendarSignalId = this._settings.connect(`changed::${KEY_SHOW_CALENDAR}`, () => {
      this._rerenderHeader();
    });
    this._panelPositionSignalId = this._settings.connect(`changed::${KEY_PANEL_POSITION}`, () => {
      this._repositionIndicator();
    });

    const onNotificationSettingsChanged = (): void => {
      this._updateNotifications(this._lastMoments);
    };
    this._notifyOnSignalId = this._settings.connect(`changed::${KEY_NOTIFY_ON}`, onNotificationSettingsChanged);
    this._notifyBeforeSignalId = this._settings.connect(`changed::${KEY_NOTIFY_BEFORE}`, onNotificationSettingsChanged);
    this._notifyBeforeMinutesSignalId = this._settings.connect(`changed::${KEY_NOTIFY_BEFORE_MINUTES}`, onNotificationSettingsChanged);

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
    if (this._settingsSignalId !== undefined && this._settings) {
      this._settings.disconnect(this._settingsSignalId);
      this._settingsSignalId = undefined;
    }
    if (this._languageSignalId !== undefined && this._settings) {
      this._settings.disconnect(this._languageSignalId);
      this._languageSignalId = undefined;
    }
    if (this._showCitySignalId !== undefined && this._settings) {
      this._settings.disconnect(this._showCitySignalId);
      this._showCitySignalId = undefined;
    }
    if (this._showCalendarSignalId !== undefined && this._settings) {
      this._settings.disconnect(this._showCalendarSignalId);
      this._showCalendarSignalId = undefined;
    }
    if (this._panelPositionSignalId !== undefined && this._settings) {
      this._settings.disconnect(this._panelPositionSignalId);
      this._panelPositionSignalId = undefined;
    }
    if (this._notifyOnSignalId !== undefined && this._settings) {
      this._settings.disconnect(this._notifyOnSignalId);
      this._notifyOnSignalId = undefined;
    }
    if (this._notifyBeforeSignalId !== undefined && this._settings) {
      this._settings.disconnect(this._notifyBeforeSignalId);
      this._notifyBeforeSignalId = undefined;
    }
    if (this._notifyBeforeMinutesSignalId !== undefined && this._settings) {
      this._settings.disconnect(this._notifyBeforeMinutesSignalId);
      this._notifyBeforeMinutesSignalId = undefined;
    }
    if (this._notificationTimeoutId !== undefined) {
      GLib.source_remove(this._notificationTimeoutId);
      this._notificationTimeoutId = undefined;
    }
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
    this._notified.clear();
    this._notifiedDateKey = undefined;
    this._lastMoments = [];
    if (this._tomorrowRetryId !== undefined) {
      GLib.source_remove(this._tomorrowRetryId);
      this._tomorrowRetryId = undefined;
    }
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
    return Math.max(NOTIFY_BEFORE_MINUTES_MIN, Math.min(NOTIFY_BEFORE_MINUTES_MAX, raw));
  }

  private _updateNotifications(moments: PrayerMoment[]): void {
    this._lastMoments = moments;

    const notifyOn = this._settings?.get_boolean(KEY_NOTIFY_ON) ?? false;
    const notifyBefore = this._settings?.get_boolean(KEY_NOTIFY_BEFORE) ?? false;

    const now = GLib.DateTime.new_now_local();
    const dateKey = now.format('%Y-%m-%d') ?? '';
    if (this._notifiedDateKey !== dateKey) {
      this._notified.clear();
      this._notifiedDateKey = dateKey;
    }

    if (!notifyOn && !notifyBefore) {
      this._disarmNotifications();
      return;
    }

    const minutes = this._getNotifyBeforeMinutes();
    let nextAt = Number.POSITIVE_INFINITY;
    let nextKey: string | undefined;
    let nextMoment: PrayerMoment | undefined;
    let nextKind: NotificationKind | undefined;

    for (const moment of moments) {
      const atUnix = moment.time.to_unix();
      const dateMomentKey = moment.time.format('%Y-%m-%d') ?? '';
      const candidates: Array<{ key: string; at: number; kind: NotificationKind }> = [];
      if (notifyOn) {
        candidates.push({ key: `${dateMomentKey}:${moment.key}:on`, at: atUnix, kind: 'at' });
      }
      if (notifyBefore) {
        candidates.push({ key: `${dateMomentKey}:${moment.key}:before`, at: atUnix - minutes * 60, kind: 'before' });
      }
      for (const candidate of candidates) {
        if (candidate.at <= now.to_unix()) continue;
        if (this._notified.has(candidate.key)) continue;
        if (candidate.at < nextAt) {
          nextAt = candidate.at;
          nextKey = candidate.key;
          nextMoment = moment;
          nextKind = candidate.kind;
        }
      }
    }

    if (!nextKey || !nextMoment || !nextKind) {
      this._disarmNotifications();
      return;
    }

    const armedKey = nextKey;
    const armedMoment = nextMoment;
    const armedKind = nextKind;
    const armedAt = nextAt;
    const delay = Math.max(1, nextAt - now.to_unix());
    this._disarmNotifications();
    this._notificationTimeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, delay, () => {
      this._notificationTimeoutId = undefined;
      const elapsed = GLib.DateTime.new_now_local().to_unix() - armedAt;
      if (elapsed <= 30) {
        this._notified.add(armedKey);
        this._fireNotification(armedMoment, armedKind);
      } else {
        this.getLogger().log(`yuk-sholat: skipped stale notification for ${armedMoment.key} (fired ${elapsed}s late)`);
      }
      this._updateNotifications(this._lastMoments);
      return GLib.SOURCE_REMOVE;
    });
  }

  private _disarmNotifications(): void {
    if (this._notificationTimeoutId !== undefined) {
      GLib.source_remove(this._notificationTimeoutId);
      this._notificationTimeoutId = undefined;
    }
  }

  private _fireNotification(moment: PrayerMoment, kind: NotificationKind): void {
    const lang = this._getLang();
    const title = moment.label;
    const body = notificationBody(kind, moment.label, this._getNotifyBeforeMinutes(), moment.timeStr, lang);
    Main.notify(title, body);
    this.getLogger().log(`yuk-sholat: notification sent (${kind}) for ${moment.key} at ${moment.timeStr}`);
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

    this._client
      .getJadwalToday(cityId)
      .then((jadwal) => {
        this._jadwal = jadwal;
        this._lastCityId = cityId;
        this._lastFetchDate = today;
        this._updateDisplay(jadwal, GLib.DateTime.new_now_local(), cityName);
      })
      .catch((err: unknown) => {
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

    const moments = this._parseMoments(entry, now);
    const { nextPrayer, nextTime, timeUntilSeconds } = this._computeNextPrayer(moments, now);

    if (nextPrayer && nextTime) {
      const countdown = this._formatDuration(timeUntilSeconds);
      this._label!.text = `${nextPrayer.label} ${countdown}`;
      this._setHeaderText(this._formatHeader(entry, cityName || jadwal.kabko));
      this._updatePrayerRows(moments);
      this._updateNotifications(moments);
      return;
    }

    const tomorrow = now.add_days(1);
    const tomorrowKey = tomorrow?.format('%Y-%m-%d') ?? '';
    const tomorrowEntry = jadwal.jadwal[tomorrowKey];
    if (tomorrowEntry) {
      this._showNextFajr(tomorrowEntry, tomorrow!, cityName || jadwal.kabko);
      return;
    }

    if (this._fetchingTomorrowKey === tomorrowKey) return;
    this._fetchTomorrow(cityName || jadwal.kabko, tomorrowKey);
  }

  private _showNextFajr(tomorrowEntry: JadwalEntry, tomorrow: GLib.DateTime, cityName: string): void {
    const tomorrowMoments = this._parseMoments(tomorrowEntry, tomorrow);
    const fajr = tomorrowMoments.find((m) => m.key === 'subuh');
    if (fajr) {
      const countdown = this._formatDuration(fajr.time.to_unix() - GLib.DateTime.new_now_local().to_unix());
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
    this._fetchingTomorrowKey = tomorrowKey;
    const cityId = this._settings?.get_string(KEY_CITY_ID) ?? '';
    this._client
      .getJadwalByDate(cityId, tomorrowKey)
      .then((jadwal) => {
        this._fetchingTomorrowKey = undefined;
        this._tomorrowRetryCount = 0;
        if (this._tomorrowRetryId !== undefined) {
          GLib.source_remove(this._tomorrowRetryId);
          this._tomorrowRetryId = undefined;
        }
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
        this._scheduleTomorrowRetry(cityName, tomorrowKey);
      });
  }

  private _scheduleTomorrowRetry(cityName: string, tomorrowKey: string): void {
    if (this._tomorrowRetryId !== undefined) {
      GLib.source_remove(this._tomorrowRetryId);
    }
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

  private _parseMoments(entry: JadwalEntry, now: GLib.DateTime): PrayerMoment[] {
    const result: PrayerMoment[] = [];
    const lang = this._getLang();
    for (const key of PRAYER_ORDER_KEYS) {
      const label = labelFor(key, lang);
      const timeStr = entry[key as keyof JadwalEntry] as string | undefined;
      if (!timeStr) continue;
      const [hours, minutes] = timeStr.split(':').map(Number);
      if (Number.isNaN(hours) || Number.isNaN(minutes)) continue;
      const time = now.add_full(0, 0, 0, -now.get_hour() + hours, -now.get_minute() + minutes, -now.get_second()) ?? now;
      result.push({ key, label, time, timeStr });
    }
    return result;
  }

  private _computeNextPrayer(
    moments: PrayerMoment[],
    now: GLib.DateTime,
  ): { nextPrayer: PrayerMoment | null; nextTime: GLib.DateTime | null; timeUntilSeconds: number } {
    let nextPrayer: PrayerMoment | null = null;
    let nextTime: GLib.DateTime | null = null;
    let timeUntilSeconds = Number.POSITIVE_INFINITY;

    for (const moment of moments) {
      const diff = moment.time.to_unix() - now.to_unix();
      if (diff >= -60 && diff < timeUntilSeconds) {
        timeUntilSeconds = Math.max(0, diff);
        nextPrayer = moment;
        nextTime = moment.time;
      }
    }

    return { nextPrayer, nextTime, timeUntilSeconds };
  }

  private _formatDuration(totalSeconds: number): string {
    return formatDuration(totalSeconds, this._getLang());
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

void Gio;
