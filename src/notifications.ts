import GLib from 'gi://GLib';

import { notificationBody, type Lang, type NotificationKind } from './i18n.js';
import type { PrayerMoment } from './prayer.js';

/** How late (seconds) a prayer notification may fire before it is skipped. */
const STALE_NOTIFICATION_SECONDS = 30;

export interface PrayerNotificationSettings {
  notifyOn: boolean;
  notifyBefore: boolean;
  beforeMinutes: number;
  lang: Lang;
}

export interface PrayerNotificationProvider {
  notify(title: string, body: string): void;
  log(message: string): void;
}

interface ArmedNotification {
  key: string;
  atUnix: number;
  moment: PrayerMoment;
  kind: NotificationKind;
}

/**
 * Schedules prayer-time notifications. Owns its GLib timeout and the
 * per-day "already notified" bookkeeping; create it in enable() and call
 * destroy() in disable().
 */
export class PrayerNotifications {
  private _provider: PrayerNotificationProvider;
  private _getSettings: (() => PrayerNotificationSettings) | undefined;
  private _timeoutId?: number;
  private _lastMoments: PrayerMoment[] = [];
  private _notified = new Set<string>();
  private _notifiedDateKey?: string;

  constructor(provider: PrayerNotificationProvider) {
    this._provider = provider;
  }

  arm(moments: PrayerMoment[], getSettings: () => PrayerNotificationSettings): void {
    this._lastMoments = moments;
    this._getSettings = getSettings;
    this.disarm();

    const next = this._pickNext(moments);
    if (!next) return;

    const delay = Math.max(1, next.atUnix - GLib.DateTime.new_now_local().to_unix());
    this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, delay, () => {
      this._timeoutId = undefined;
      this._fire(next);
      this.refresh();
      return GLib.SOURCE_REMOVE;
    });
  }

  /** Re-arm for the last known moments, used when notification settings change. */
  refresh(): void {
    const getSettings = this._getSettings;
    if (!getSettings || this._lastMoments.length === 0) return;
    this.arm(this._lastMoments, getSettings);
  }

  /** Forget which prayers were already notified. */
  reset(): void {
    this._notified.clear();
    this._notifiedDateKey = undefined;
  }

  disarm(): void {
    if (this._timeoutId !== undefined) {
      GLib.source_remove(this._timeoutId);
      this._timeoutId = undefined;
    }
  }

  destroy(): void {
    this.disarm();
    this.reset();
    this._lastMoments = [];
    this._getSettings = undefined;
  }

  private _fire(next: ArmedNotification): void {
    const settings = this._getSettings!();
    const elapsed = GLib.DateTime.new_now_local().to_unix() - next.atUnix;
    if (elapsed > STALE_NOTIFICATION_SECONDS) {
      this._provider.log(`skipped stale notification for ${next.moment.key} (fired ${elapsed}s late)`);
      return;
    }
    this._notified.add(next.key);
    const body = notificationBody(next.kind, next.moment.label, settings.beforeMinutes, next.moment.timeStr, settings.lang);
    this._provider.notify(next.moment.label, body);
    this._provider.log(`notification sent (${next.kind}) for ${next.moment.key} at ${next.moment.timeStr}`);
  }

  private _pickNext(moments: PrayerMoment[]): ArmedNotification | null {
    const settings = this._getSettings!();
    const now = GLib.DateTime.new_now_local();
    const todayKey = now.format('%Y-%m-%d') ?? '';
    if (this._notifiedDateKey !== todayKey) {
      this._notified.clear();
      this._notifiedDateKey = todayKey;
    }
    if (!settings.notifyOn && !settings.notifyBefore) return null;

    let next: ArmedNotification | null = null;
    for (const moment of moments) {
      const momentDateKey = GLib.DateTime.new_from_unix_local(moment.timeUnix).format('%Y-%m-%d') ?? '';
      const candidates: Array<Omit<ArmedNotification, 'moment'>> = [];
      if (settings.notifyOn) {
        candidates.push({ key: `${momentDateKey}:${moment.key}:on`, atUnix: moment.timeUnix, kind: 'at' });
      }
      if (settings.notifyBefore) {
        candidates.push({
          key: `${momentDateKey}:${moment.key}:before`,
          atUnix: moment.timeUnix - settings.beforeMinutes * 60,
          kind: 'before',
        });
      }
      for (const candidate of candidates) {
        if (candidate.atUnix <= now.to_unix()) continue;
        if (this._notified.has(candidate.key)) continue;
        if (!next || candidate.atUnix < next.atUnix) {
          next = { ...candidate, moment };
        }
      }
    }
    return next;
  }
}
