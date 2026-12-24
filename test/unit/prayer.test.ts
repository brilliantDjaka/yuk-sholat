import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import type { PrayerDay } from '../../src/calculation.js';
import {
  PRAYER_ORDER_KEYS,
  computeNextPrayer,
  momentsForDay,
  type PrayerMoment,
} from '../../src/prayer.js';
import type { PrayerKey } from '../../src/i18n.js';

// Fixed absolute instants: 2026-12-24 04:04..19:25 WIB (UTC+7).
const BASE_UNIX = 1_798_000_000;
const TIMES: Record<PrayerKey, number> = {
  imsak: BASE_UNIX,
  subuh: BASE_UNIX + 600,
  terbit: BASE_UNIX + 5400,
  dhuha: BASE_UNIX + 7140,
  dzuhur: BASE_UNIX + 28320,
  ashar: BASE_UNIX + 40680,
  maghrib: BASE_UNIX + 50760,
  isya: BASE_UNIX + 55260,
};

function sampleDay(): PrayerDay {
  return {
    date: { year: 2026, month: 12, day: 24 },
    tanggal: 'Kamis, 24/12/2026',
    times: { ...TIMES },
  };
}

describe('prayer — momentsForDay', () => {
  test('yields all moments in canonical order', () => {
    const moments = momentsForDay(sampleDay(), 'en', 'Asia/Jakarta');
    assert.equal(moments.length, PRAYER_ORDER_KEYS.length);
    assert.deepEqual(
      moments.map((m) => m.key),
      [...PRAYER_ORDER_KEYS],
    );
  });

  test('labels follow the requested language', () => {
    const en = momentsForDay(sampleDay(), 'en', 'Asia/Jakarta');
    const id = momentsForDay(sampleDay(), 'id', 'Asia/Jakarta');
    assert.equal(en.find((m) => m.key === 'subuh')?.label, 'Fajr');
    assert.equal(id.find((m) => m.key === 'subuh')?.label, 'Subuh');
  });

  test('keeps absolute unix seconds and formats in the city timezone', () => {
    const moments = momentsForDay(sampleDay(), 'en', 'Asia/Jakarta');
    const imsak = moments.find((m) => m.key === 'imsak');
    assert.equal(imsak?.timeUnix, TIMES.imsak);
    const expected = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(TIMES.imsak * 1000));
    assert.equal(imsak?.timeStr, expected);

    // Same instant is a different wall-clock time in another timezone.
    const utc = momentsForDay(sampleDay(), 'en', 'UTC');
    assert.equal(
      utc.find((m) => m.key === 'imsak')?.timeStr,
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(new Date(TIMES.imsak * 1000)),
    );
  });
});

describe('prayer — computeNextPrayer', () => {
  const moments: PrayerMoment[] = [
    { key: 'subuh', label: 'Fajr', timeUnix: BASE_UNIX, timeStr: '04:14' },
    { key: 'dzuhur', label: 'Dhuhr', timeUnix: BASE_UNIX + 7200, timeStr: '11:56' },
    { key: 'maghrib', label: 'Maghrib', timeUnix: BASE_UNIX + 10800, timeStr: '18:10' },
  ];

  test('before all moments picks the first', () => {
    const next = computeNextPrayer(moments, BASE_UNIX - 3600);
    assert.equal(next?.moment.key, 'subuh');
    assert.equal(next?.secondsUntil, 3600);
  });

  test('exactly at a moment gives zero countdown', () => {
    const next = computeNextPrayer(moments, BASE_UNIX);
    assert.equal(next?.moment.key, 'subuh');
    assert.equal(next?.secondsUntil, 0);
  });

  test('within the grace window keeps the moment that just passed', () => {
    const next = computeNextPrayer(moments, BASE_UNIX + 30);
    assert.equal(next?.moment.key, 'subuh');
    assert.equal(next?.secondsUntil, 0);
  });

  test('after the grace window moves to the next moment', () => {
    const next = computeNextPrayer(moments, BASE_UNIX + 61);
    assert.equal(next?.moment.key, 'dzuhur');
    assert.equal(next?.secondsUntil, 7200 - 61);
  });

  test('after the last moment returns null', () => {
    assert.equal(computeNextPrayer(moments, BASE_UNIX + 10800 + 61), null);
  });

  test('custom grace window', () => {
    assert.equal(computeNextPrayer(moments, BASE_UNIX + 1, 0)?.moment.key, 'dzuhur');
    assert.equal(computeNextPrayer(moments, BASE_UNIX + 1, 60)?.moment.key, 'subuh');
  });

  test('empty moments return null', () => {
    assert.equal(computeNextPrayer([], BASE_UNIX), null);
  });
});
