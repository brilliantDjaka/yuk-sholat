// Integration tests for the SholatClient against the real myquran.com API.
//
// These hit the network. They are skipped automatically when offline (the
// INFO endpoint is used as a cheap connectivity probe). Run with:
//
//   devbox run test:integration
//
// Set YUK_SHOLAT_INTEGRATION=0 to force-skip even on a connected machine.

import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';

import { SholatClient, SholatError } from '../../src/api/sholat.js';
import { FetchHttpBackend } from '../lib/http.js';

const BASE = 'https://api.myquran.com/v3/';
const KNOWN_CITY_ID = 'eda80a3d5b344bc40f3bc04f65b7a357'; // KOTA KEDIRI
const ENABLED = process.env.YUK_SHOLAT_INTEGRATION !== '0';

let online = false;

before(async () => {
  if (!ENABLED) return;
  try {
    const res = await fetch(`${BASE}sholat`, { signal: AbortSignal.timeout(5000) });
    online = res.ok;
  } catch {
    online = false;
  }
});

function integrationTest(name: string, fn: () => Promise<void>): void {
  test(name, { skip: !ENABLED || !online }, fn);
}

describe('SholatClient — live API', () => {
  const client = new SholatClient(new FetchHttpBackend());

  integrationTest('getInfo returns SholatInfo with expected fields', async () => {
    const info = await client.getInfo();
    assert.equal(typeof info.name, 'string');
    assert.ok(info.name.length > 0);
    assert.equal(typeof info.source, 'string');
    assert.ok(info.source.length > 0);
  });

  integrationTest('getAllCities returns a non-empty list with id + lokasi', async () => {
    const cities = await client.getAllCities();
    assert.ok(cities.length > 100, 'expected many cities');
    for (const c of cities.slice(0, 5)) {
      assert.equal(typeof c.id, 'string');
      assert.ok(c.id.length > 0);
      assert.equal(typeof c.lokasi, 'string');
      assert.ok(c.lokasi.length > 0);
    }
  });

  integrationTest('findCities("kediri") returns KOTA KEDIRI', async () => {
    const cities = await client.findCities('kediri');
    assert.ok(cities.length > 0);
    const kediri = cities.find((c) => c.lokasi.includes('KEDIRI'));
    assert.ok(kediri, 'KEDIRI present in results');
  });

  integrationTest('getJadwalToday returns today\'s prayer times', async () => {
    const jadwal = await client.getJadwalToday(KNOWN_CITY_ID);
    assert.equal(jadwal.id, KNOWN_CITY_ID);
    assert.ok(jadwal.kabko.length > 0);
    assert.ok(jadwal.prov.length > 0);

    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
    // The API keys jadwal by Asia/Jakarta date; accept either UTC or local date.
    const local = new Date(Date.now() - 7 * 3600_000).toISOString().slice(0, 10);
    const entry = jadwal.jadwal[today] ?? jadwal.jadwal[local];
    assert.ok(entry, `jadwal has an entry for today (${today} or ${local})`);
    assert.ok(entry.subuh, 'subuh present');
    assert.ok(entry.dzuhur, 'dzuhur present');
    assert.ok(entry.maghrib, 'maghrib present');
    assert.ok(entry.isya, 'isya present');
    // Times are HH:MM
    assert.match(entry.subuh, /^\d{2}:\d{2}$/);
  });

  integrationTest('getJadwalToday with a bogus id throws SholatError', async () => {
    await assert.rejects(
      () => client.getJadwalToday('not-a-real-id'),
      (err: unknown) => {
        assert.ok(err instanceof SholatError, 'SholatError for bad id');
        return true;
      },
    );
  });

  integrationTest('getJadwalByDate returns a schedule for a given date', async () => {
    const tomorrow = new Date(Date.now() + 86400_000);
    const date = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    const jadwal = await client.getJadwalByDate(KNOWN_CITY_ID, date);
    assert.equal(jadwal.id, KNOWN_CITY_ID);
    const entry = jadwal.jadwal[date];
    assert.ok(entry, `jadwal has an entry for ${date}`);
    assert.match(entry.subuh, /^\d{2}:\d{2}$/);
  });
});