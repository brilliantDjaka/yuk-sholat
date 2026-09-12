import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  PRAYER_ORDER_KEYS,
  computeNextPrayer,
  parseMoments,
  parseTimeStr,
  type LocalDay,
  type PrayerMoment,
} from '../../src/prayer.js';
import type { JadwalEntry } from '../../src/api/sholat.js';
import type { PrayerKey } from '../../src/i18n.js';

// Fake day: local wall-clock maps linearly onto a fixed base epoch.
const BASE = 1_700_000_000;
const fakeDay: LocalDay = {
  unixAt(hours: number, minutes: number): number {
    return BASE + hours * 3600 + minutes * 60;
  },
};

const FULL_TIMES = {
  imsak: '04:00',
  subuh: '04:15',
  terbit: '05:30',
  dhuha: '06:00',
  dzuhur: '11:45',
  ashar: '15:10',
  maghrib: '17:40',
  isya: '19:00',
};

function entryWith(overrides: Partial<Record<PrayerKey, string>> = {}): JadwalEntry {
  return {
    tanggal: 'Senin, 17/08/2026',
    ...FULL_TIMES,
    ...overrides,
  };
}

describe('prayer — parseTimeStr', () => {
  test('two-digit values', () => {
    assert.deepEqual(parseTimeStr('04:15'), { hours: 4, minutes: 15 });
    assert.deepEqual(parseTimeStr('00:00'), { hours: 0, minutes: 0 });
    assert.deepEqual(parseTimeStr('23:59'), { hours: 23, minutes: 59 });
  });

  test('single-digit values', () => {
    assert.deepEqual(parseTimeStr('4:5'), { hours: 4, minutes: 5 });
  });

  test('rejects out-of-range values', () => {
    assert.equal(parseTimeStr('24:00'), null);
    assert.equal(parseTimeStr('04:60'), null);
    assert.equal(parseTimeStr('99:99'), null);
  });

  test('rejects malformed values', () => {
    assert.equal(parseTimeStr('abcd'), null);
    assert.equal(parseTimeStr('04'), null);
    assert.equal(parseTimeStr('04:15:30'), null);
    assert.equal(parseTimeStr(''), null);
    assert.equal(parseTimeStr('04:'), null);
  });
});

describe('prayer — parseMoments', () => {
  test('full entry yields all moments in canonical order', () => {
    const moments = parseMoments(entryWith(), fakeDay, 'en');
    assert.equal(moments.length, PRAYER_ORDER_KEYS.length);
    assert.deepEqual(moments.map((m) => m.key), [...PRAYER_ORDER_KEYS]);
  });

  test('labels follow the requested language', () => {
    const en = parseMoments(entryWith(), fakeDay, 'en');
    const id = parseMoments(entryWith(), fakeDay, 'id');
    assert.equal(en.find((m) => m.key === 'subuh')?.label, 'Fajr');
    assert.equal(id.find((m) => m.key === 'subuh')?.label, 'Subuh');
  });

  test('timeUnix comes from the day adapter', () => {
    const moments = parseMoments(entryWith(), fakeDay, 'en');
    const subuh = moments.find((m) => m.key === 'subuh');
    assert.equal(subuh?.timeUnix, BASE + 4 * 3600 + 15 * 60);
    assert.equal(subuh?.timeStr, '04:15');
  });

  test('missing or invalid times are skipped', () => {
    const moments = parseMoments(entryWith({ imsak: '', dhuha: '99:99', terbit: 'junk' }), fakeDay, 'en');
    assert.deepEqual(
      moments.map((m) => m.key),
      ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'],
    );
  });
});

describe('prayer — computeNextPrayer', () => {
  const moments: PrayerMoment[] = [
    { key: 'subuh', label: 'Fajr', timeUnix: BASE, timeStr: '04:15' },
    { key: 'dzuhur', label: 'Dhuhr', timeUnix: BASE + 7200, timeStr: '11:45' },
    { key: 'maghrib', label: 'Maghrib', timeUnix: BASE + 10800, timeStr: '17:40' },
  ];

  test('before all moments picks the first', () => {
    const next = computeNextPrayer(moments, BASE - 3600);
    assert.equal(next?.moment.key, 'subuh');
    assert.equal(next?.secondsUntil, 3600);
  });

  test('exactly at a moment gives zero countdown', () => {
    const next = computeNextPrayer(moments, BASE);
    assert.equal(next?.moment.key, 'subuh');
    assert.equal(next?.secondsUntil, 0);
  });

  test('within the grace window keeps the moment that just passed', () => {
    const next = computeNextPrayer(moments, BASE + 30);
    assert.equal(next?.moment.key, 'subuh');
    assert.equal(next?.secondsUntil, 0);
  });

  test('after the grace window moves to the next moment', () => {
    const next = computeNextPrayer(moments, BASE + 61);
    assert.equal(next?.moment.key, 'dzuhur');
    assert.equal(next?.secondsUntil, 7200 - 61);
  });

  test('after the last moment returns null', () => {
    assert.equal(computeNextPrayer(moments, BASE + 10800 + 61), null);
  });

  test('custom grace window', () => {
    assert.equal(computeNextPrayer(moments, BASE + 1, 0)?.moment.key, 'dzuhur');
    assert.equal(computeNextPrayer(moments, BASE + 1, 60)?.moment.key, 'subuh');
  });

  test('empty moments return null', () => {
    assert.equal(computeNextPrayer([], BASE), null);
  });
});
