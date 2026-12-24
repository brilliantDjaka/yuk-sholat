// Pure prayer-time helpers (no GI imports) so they can be unit-tested in Node.

import type { PrayerDay } from './calculation.js';
import { labelFor, type Lang, type PrayerKey } from './i18n.js';
import { formatTimeInZone } from './timezone.js';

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
  /** Unix seconds at which the moment occurs (absolute instant). */
  timeUnix: number;
  timeStr: string;
}

/** Convert a computed prayer day into localized moments in the city's timezone. */
export function momentsForDay(day: PrayerDay, lang: Lang, timeZone: string): PrayerMoment[] {
  return PRAYER_ORDER_KEYS.map((key) => {
    const timeUnix = day.times[key];
    return {
      key,
      label: labelFor(key, lang),
      timeUnix,
      timeStr: formatTimeInZone(timeUnix, timeZone),
    };
  });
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
