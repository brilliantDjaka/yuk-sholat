import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { normalizeLang, labelFor, formatTanggal, notificationBody, type Lang, type PrayerKey } from '../../src/i18n.js';

const PRAYER_KEYS: PrayerKey[] = ['imsak', 'subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'];
const DAY_ALIASES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Ahad', 'Minggu'];

describe('i18n — normalizeLang', () => {
  test('id stays id', () => assert.equal(normalizeLang('id'), 'id'));
  test('en stays en', () => assert.equal(normalizeLang('en'), 'en'));
  test('unknown falls back to en', () => assert.equal(normalizeLang('xx'), 'en'));
  test('empty falls back to en', () => assert.equal(normalizeLang(''), 'en'));
  test('case-sensitive: ID is not id', () => assert.equal(normalizeLang('ID'), 'en'));
});

describe('i18n — labelFor', () => {
  test('en labels', () => {
    assert.equal(labelFor('imsak', 'en'), 'Imsak');
    assert.equal(labelFor('subuh', 'en'), 'Fajr');
    assert.equal(labelFor('terbit', 'en'), 'Sunrise');
    assert.equal(labelFor('dhuha', 'en'), 'Dhuha');
    assert.equal(labelFor('dzuhur', 'en'), 'Dhuhr');
    assert.equal(labelFor('ashar', 'en'), 'Asr');
    assert.equal(labelFor('maghrib', 'en'), 'Maghrib');
    assert.equal(labelFor('isya', 'en'), 'Isha');
  });

  test('id labels', () => {
    assert.equal(labelFor('imsak', 'id'), 'Imsak');
    assert.equal(labelFor('subuh', 'id'), 'Subuh');
    assert.equal(labelFor('terbit', 'id'), 'Terbit');
    assert.equal(labelFor('dhuha', 'id'), 'Dhuha');
    assert.equal(labelFor('dzuhur', 'id'), 'Zuhur');
    assert.equal(labelFor('ashar', 'id'), 'Asar');
    assert.equal(labelFor('maghrib', 'id'), 'Magrib');
    assert.equal(labelFor('isya', 'id'), 'Isya');
  });

  test('dhuha is Dhuha in both languages', () => {
    assert.equal(labelFor('dhuha', 'en'), 'Dhuha');
    assert.equal(labelFor('dhuha', 'id'), 'Dhuha');
  });
});

describe('i18n — formatTanggal', () => {
  test('en translates all ID day names', () => {
    assert.equal(formatTanggal('Senin, 17/08/2026', 'en'), 'Monday, 17/08/2026');
    assert.equal(formatTanggal('Selasa, 17/08/2026', 'en'), 'Tuesday, 17/08/2026');
    assert.equal(formatTanggal('Rabu, 17/08/2026', 'en'), 'Wednesday, 17/08/2026');
    assert.equal(formatTanggal('Kamis, 17/08/2026', 'en'), 'Thursday, 17/08/2026');
    assert.equal(formatTanggal('Jumat, 17/08/2026', 'en'), 'Friday, 17/08/2026');
    assert.equal(formatTanggal('Sabtu, 17/08/2026', 'en'), 'Saturday, 17/08/2026');
    assert.equal(formatTanggal('Ahad, 17/08/2026', 'en'), 'Sunday, 17/08/2026');
  });

  test('id keeps canonical Ahad and normalizes Minggu alias', () => {
    assert.equal(formatTanggal('Ahad, 17/08/2026', 'id'), 'Ahad, 17/08/2026');
    assert.equal(formatTanggal('Minggu, 17/08/2026', 'id'), 'Ahad, 17/08/2026');
    assert.equal(formatTanggal('Senin, 17/08/2026', 'id'), 'Senin, 17/08/2026');
  });

  test('en maps both Minggu and Ahad to Sunday', () => {
    assert.equal(formatTanggal('Minggu, 17/08/2026', 'en'), 'Sunday, 17/08/2026');
    assert.equal(formatTanggal('Ahad, 17/08/2026', 'en'), 'Sunday, 17/08/2026');
  });

  test('unknown day falls back to raw', () => {
    assert.equal(formatTanggal('Foo, 17/08/2026', 'en'), 'Foo, 17/08/2026');
    assert.equal(formatTanggal('Foo, 17/08/2026', 'id'), 'Foo, 17/08/2026');
  });

  test('empty string returns empty', () => {
    assert.equal(formatTanggal('', 'en'), '');
    assert.equal(formatTanggal('', 'id'), '');
  });

  test('missing comma returns raw string', () => {
    assert.equal(formatTanggal('Senin 17/08/2026', 'en'), 'Senin 17/08/2026');
  });

  test('trims whitespace around day and date', () => {
    assert.equal(formatTanggal('Senin , 17/08/2026', 'en'), 'Monday, 17/08/2026');
    assert.equal(formatTanggal(' Senin,  17/08/2026 ', 'en'), 'Monday, 17/08/2026');
  });
});

describe('i18n — notificationBody', () => {
  test('en "at" message', () => {
    assert.equal(notificationBody('at', 'Dhuhr', 10, '12:00', 'en'), 'Time for Dhuhr — 12:00');
  });

  test('en "before" message', () => {
    assert.equal(notificationBody('before', 'Dhuhr', 10, '12:00', 'en'), 'Dhuhr in 10 minutes — 12:00');
  });

  test('id "at" message', () => {
    assert.equal(notificationBody('at', 'Zuhur', 10, '12:00', 'id'), 'Waktu Zuhur — 12:00');
  });

  test('id "before" message', () => {
    assert.equal(notificationBody('before', 'Zuhur', 15, '12:00', 'id'), 'Zuhur dalam 15 menit — 12:00');
  });

  test('substitutes every placeholder', () => {
    assert.ok(!notificationBody('before', 'Isha', 30, '18:30', 'id').includes('{'));
    assert.ok(!notificationBody('at', 'Isha', 30, '18:30', 'en').includes('{'));
  });
});

describe('i18n — locale JSON completeness', () => {
  for (const lang of ['en', 'id'] as Lang[]) {
    test(`${lang}.json has every PrayerKey`, () => {
      const raw = fs.readFileSync(`src/locales/${lang}.json`, 'utf-8');
      const data = JSON.parse(raw) as { prayers: Record<string, string>; days: Record<string, string> };
      for (const key of PRAYER_KEYS) {
        assert.ok(data.prayers[key], `${lang}.json missing prayers.${key}`);
        assert.equal(typeof data.prayers[key], 'string');
      }
    });

    test(`${lang}.json has every day alias`, () => {
      const raw = fs.readFileSync(`src/locales/${lang}.json`, 'utf-8');
      const data = JSON.parse(raw) as { prayers: Record<string, string>; days: Record<string, string> };
      for (const day of DAY_ALIASES) {
        assert.ok(data.days[day] !== undefined, `${lang}.json missing days.${day}`);
      }
    });

    test(`${lang}.json has notification templates`, () => {
      const raw = fs.readFileSync(`src/locales/${lang}.json`, 'utf-8');
      const data = JSON.parse(raw) as {
        notifications?: { at?: string; before?: string };
      };
      assert.equal(typeof data.notifications?.at, 'string', `${lang}.json missing notifications.at`);
      assert.equal(typeof data.notifications?.before, 'string', `${lang}.json missing notifications.before`);
      for (const key of ['{prayer}', '{time}']) {
        assert.ok(
          data.notifications!.at!.includes(key) && data.notifications!.before!.includes(key),
          `${lang}.json notification templates must contain ${key}`,
        );
      }
      assert.ok(
        data.notifications!.before!.includes('{minutes}'),
        `${lang}.json notifications.before must contain {minutes}`,
      );
    });
  }

  test('no hardcoded display strings remain in src/i18n.ts (only keys, types, and logic)', () => {
    const src = fs.readFileSync('src/i18n.ts', 'utf-8');
    for (const needle of ['Fajr', 'Subuh', 'Sunrise', 'Terbit', 'Zuhur', 'Asar', 'Magrib', 'Monday', 'Senin']) {
      assert.equal(src.includes(`"${needle}"`), false, `src/i18n.ts must not hardcode "${needle}"`);
      assert.equal(src.includes(`'${needle}'`), false, `src/i18n.ts must not hardcode '${needle}'`);
    }
  });
});
