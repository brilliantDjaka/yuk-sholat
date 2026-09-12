// Pure prayer-time helpers (no GI imports) so they can be unit-tested in Node.

import type { JadwalEntry } from './api/sholat.js';
import { labelFor, type Lang, type PrayerKey } from './i18n.js';

export const PRAYER_ORDER_KEYS: readonly PrayerKey[] = [
  'imsak',
  'subuh',
  'terbit',
  'dhuha',
  'dzuhur',
  'ashar',
  'maghrib',
  'isya',
];

export interface PrayerMoment {
  key: PrayerKey;
  label: string;
  /** Unix seconds at which the moment occurs (local wall-clock time). */
  timeUnix: number;
  timeStr: string;
}

/** A calendar day that can resolve a local wall-clock time to unix seconds. */
export interface LocalDay {
  unixAt(hours: number, minutes: number): number;
}

export function parseTimeStr(timeStr: string): { hours: number; minutes: number } | null {
  const parts = timeStr.split(':');
  if (parts.length !== 2) return null;
  const [hoursRaw, minutesRaw] = parts;
  if (!/^\d{1,2}$/.test(hoursRaw) || !/^\d{1,2}$/.test(minutesRaw)) return null;
  const hours = Number(hoursRaw);
  const minutes = Number(minutesRaw);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

/** Map a schedule entry to localized moments for a specific calendar day. */
export function parseMoments(entry: JadwalEntry, day: LocalDay, lang: Lang): PrayerMoment[] {
  const result: PrayerMoment[] = [];
  for (const key of PRAYER_ORDER_KEYS) {
    const timeStr = entry[key];
    if (!timeStr) continue;
    const parsed = parseTimeStr(timeStr);
    if (!parsed) continue;
    result.push({
      key,
      label: labelFor(key, lang),
      timeUnix: day.unixAt(parsed.hours, parsed.minutes),
      timeStr,
    });
  }
  return result;
}

export interface NextPrayer {
  moment: PrayerMoment;
  secondsUntil: number;
}

/**
 * Pick the prayer to display: the earliest moment that has not passed yet,
 * or — up to `graceSeconds` after a moment — the moment that just passed,
 * so the countdown can show 0:00 during the prayer window.
 */
export function computeNextPrayer(
  moments: PrayerMoment[],
  nowUnix: number,
  graceSeconds = 60,
): NextPrayer | null {
  let next: PrayerMoment | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const moment of moments) {
    const diff = moment.timeUnix - nowUnix;
    if (diff >= -graceSeconds && diff < bestDiff) {
      bestDiff = diff;
      next = moment;
    }
  }
  if (!next) return null;
  return { moment: next, secondsUntil: Math.max(0, bestDiff) };
}
