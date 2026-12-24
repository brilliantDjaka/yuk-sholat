import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  addDays,
  datePartsInZone,
  dayNameForDate,
  formatTanggalKey,
  formatTimeInZone,
} from '../../src/timezone.js';

describe('timezone — formatTimeInZone', () => {
  // 2026-12-24T00:00:00Z is 07:00 in Jakarta (UTC+7).
  const instant = Date.UTC(2026, 11, 24, 0, 0, 0) / 1000;

  test('formats in the requested timezone', () => {
    assert.equal(formatTimeInZone(instant, 'UTC'), '00:00');
    assert.equal(formatTimeInZone(instant, 'Asia/Jakarta'), '07:00');
    assert.equal(formatTimeInZone(instant, 'America/New_York'), '19:00');
  });

  test('midnight is 00:00, not 24:00', () => {
    const midnightWib = Date.UTC(2026, 11, 23, 17, 0, 0) / 1000;
    assert.equal(formatTimeInZone(midnightWib, 'Asia/Jakarta'), '00:00');
  });
});

describe('timezone — datePartsInZone', () => {
  test('resolves the local calendar date', () => {
    const instant = Date.UTC(2026, 11, 24, 18, 0, 0) / 1000; // 01:00 next day in Jakarta
    assert.deepEqual(datePartsInZone(instant, 'UTC'), { year: 2026, month: 12, day: 24 });
    assert.deepEqual(datePartsInZone(instant, 'Asia/Jakarta'), { year: 2026, month: 12, day: 25 });
  });
});

describe('timezone — calendar helpers', () => {
  test('addDays handles month and year boundaries', () => {
    assert.deepEqual(addDays({ year: 2026, month: 12, day: 31 }, 1), { year: 2027, month: 1, day: 1 });
    assert.deepEqual(addDays({ year: 2028, month: 2, day: 28 }, 1), { year: 2028, month: 2, day: 29 });
    assert.deepEqual(addDays({ year: 2026, month: 3, day: 1 }, -1), { year: 2026, month: 2, day: 28 });
  });

  test('day names and header date key', () => {
    assert.equal(dayNameForDate({ year: 2026, month: 12, day: 24 }), 'Kamis');
    assert.equal(formatTanggalKey({ year: 2026, month: 12, day: 24 }), 'Kamis, 24/12/2026');
    assert.equal(formatTanggalKey({ year: 2026, month: 8, day: 17 }), 'Senin, 17/08/2026');
  });
});
