import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { computePrayerDay, type PrayerDay } from '../../src/calculation.js';
import { formatTimeInZone } from '../../src/timezone.js';

const JAKARTA = { latitude: -6.2146, longitude: 106.8451, countryCode: 'ID' };

function formatted(day: PrayerDay | null, timeZone: string): Record<string, string> {
  assert.ok(day, 'expected valid prayer day');
  const result: Record<string, string> = {};
  for (const [key, unix] of Object.entries(day.times)) {
    result[key] = formatTimeInZone(unix, timeZone);
  }
  return result;
}

describe('calculation — Kemenag preset (Indonesia)', () => {
  test('Jakarta 2026-12-24 matches the Kemenag table shape', () => {
    const day = computePrayerDay({
      ...JAKARTA,
      method: 'auto',
      madhab: 'auto',
      date: { year: 2026, month: 12, day: 24 },
    });
    assert.ok(day);
    assert.equal(day.tanggal, 'Kamis, 24/12/2026');
    assert.deepEqual(formatted(day, 'Asia/Jakarta'), {
      imsak: '04:04',
      subuh: '04:14',
      terbit: '05:34',
      dhuha: '06:03',
      dzuhur: '11:56',
      ashar: '15:22',
      maghrib: '18:10',
      isya: '19:25',
    });
  });

  test('imsak is 10 minutes before Fajr', () => {
    const day = computePrayerDay({
      ...JAKARTA,
      method: 'auto',
      madhab: 'auto',
      date: { year: 2026, month: 12, day: 24 },
    });
    assert.ok(day);
    assert.equal(day.times.subuh - day.times.imsak, 10 * 60);
  });

  test('Kemenag preset differs from MWL for Fajr/Isha', () => {
    const kemenag = computePrayerDay({ ...JAKARTA, method: 'auto', madhab: 'auto', date: { year: 2026, month: 12, day: 24 } });
    const mwl = computePrayerDay({ ...JAKARTA, method: 'mwl', madhab: 'auto', date: { year: 2026, month: 12, day: 24 } });
    assert.ok(kemenag && mwl);
    assert.notEqual(kemenag.times.subuh, mwl.times.subuh);
    assert.notEqual(kemenag.times.isya, mwl.times.isya);
  });
});

describe('calculation — methods and madhab', () => {
  test('Hanafi Asr is later than Shafi Asr', () => {
    const date = { year: 2026, month: 12, day: 24 };
    const shafi = computePrayerDay({ ...JAKARTA, method: 'mwl', madhab: 'shafi', date });
    const hanafi = computePrayerDay({ ...JAKARTA, method: 'mwl', madhab: 'hanafi', date });
    assert.ok(shafi && hanafi);
    assert.equal(formatTimeInZone(shafi.times.ashar, 'Asia/Jakarta'), '15:19');
    assert.equal(formatTimeInZone(hanafi.times.ashar, 'Asia/Jakarta'), '16:21');
    assert.ok(hanafi.times.ashar > shafi.times.ashar);
  });

  test('country default madhab applies without override', () => {
    const date = { year: 2026, month: 12, day: 24 };
    const auto = computePrayerDay({
      latitude: 24.8607,
      longitude: 67.0011,
      countryCode: 'PK',
      method: 'auto',
      madhab: 'auto',
      date,
    });
    const shafi = computePrayerDay({
      latitude: 24.8607,
      longitude: 67.0011,
      countryCode: 'PK',
      method: 'auto',
      madhab: 'shafi',
      date,
    });
    assert.ok(auto && shafi);
    assert.ok(auto.times.ashar > shafi.times.ashar);
  });

  test('Saudi Arabia uses Umm al-Qura by default', () => {
    const date = { year: 2026, month: 12, day: 24 };
    const makkah = computePrayerDay({
      latitude: 21.4266,
      longitude: 39.8256,
      countryCode: 'SA',
      method: 'auto',
      madhab: 'auto',
      date,
    });
    const mwl = computePrayerDay({
      latitude: 21.4266,
      longitude: 39.8256,
      countryCode: 'SA',
      method: 'mwl',
      madhab: 'auto',
      date,
    });
    assert.ok(makkah && mwl);
    assert.notEqual(makkah.times.subuh, mwl.times.subuh);
    assert.notEqual(makkah.times.isya, mwl.times.isya);
    assert.equal(makkah.times.maghrib, mwl.times.maghrib);
  });
});

describe('calculation — absolute instants', () => {
  test('times are timezone-independent absolute instants', () => {
    const date = { year: 2026, month: 12, day: 24 };
    const day = computePrayerDay({ ...JAKARTA, method: 'auto', madhab: 'auto', date });
    assert.ok(day);
    // 04:14 WIB (UTC+7) is 21:14 UTC on the previous day.
    assert.equal(formatTimeInZone(day.times.subuh, 'UTC'), '21:14');
  });

  test('every moment is a whole second in sorted order', () => {
    const day = computePrayerDay({ ...JAKARTA, method: 'auto', madhab: 'auto', date: { year: 2026, month: 12, day: 24 } });
    assert.ok(day);
    const ordered = ['imsak', 'subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'] as const;
    let previous = Number.NEGATIVE_INFINITY;
    for (const key of ordered) {
      const value: number = day.times[key];
      assert.equal(Number.isInteger(value), true);
      assert.ok(value > previous, `${key} should follow the previous moment`);
      previous = value;
    }
  });
});
