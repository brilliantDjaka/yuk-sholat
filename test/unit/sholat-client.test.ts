// Unit tests for SholatClient — fully isolated, no network.
//
// The client's HTTP transport is injected (`MockHttpBackend`), so these
// tests exercise the real URL-building, status-code handling, JSON parsing,
// and `assertStatus` logic in `src/api/sholat.ts` without `gi://Soup`.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { SholatClient, SholatError } from '../../src/api/sholat.js';
import { MockHttpBackend } from '../lib/http.js';

const BASE = 'https://api.myquran.com/v3/';

describe('SholatClient — URL building', () => {
  test('getInfo hits GET /sholat', async () => {
    const http = new MockHttpBackend().enqueueJson(200, {
      status: true,
      message: 'success',
      data: { name: 'Jadwal Sholat', desc: 'd', lang: 'id', last_update: 'x', source: 'y' },
    });
    const client = new SholatClient(http);

    const info = await client.getInfo();

    assert.equal(http.requests.length, 1);
    assert.equal(http.requests[0], `${BASE}sholat`);
    assert.equal(info.name, 'Jadwal Sholat');
    assert.equal(info.source, 'y');
  });

  test('findCities encodes the keyword into the path', async () => {
    const http = new MockHttpBackend().enqueueJson(200, {
      status: true,
      message: 'success',
      data: [{ id: 'abc', lokasi: 'KOTA KEDIRI' }],
    });
    const client = new SholatClient(http);

    const cities = await client.findCities('kota kediri');

    assert.equal(http.requests[0], `${BASE}sholat/kabkota/cari/kota%20kediri`);
    assert.equal(cities.length, 1);
    assert.equal(cities[0].lokasi, 'KOTA KEDIRI');
  });

  test('getAllCities hits GET /sholat/kabkota/semua', async () => {
    const http = new MockHttpBackend().enqueueJson(200, {
      status: true,
      message: 'success',
      data: [],
    });
    const client = new SholatClient(http);

    await client.getAllCities();

    assert.equal(http.requests[0], `${BASE}sholat/kabkota/semua`);
  });

  test('getJadwalToday encodes the city id', async () => {
    const http = new MockHttpBackend().enqueueJson(200, {
      status: true,
      message: 'success',
      data: {
        id: 'eda80a3d5b344bc40f3bc04f65b7a357',
        kabko: 'KOTA KEDIRI',
        prov: 'JAWA TIMUR',
        jadwal: {
          '2026-08-13': {
            tanggal: 'Kamis, 13/08/2026', imsak: '04:13', subuh: '04:23',
            terbit: '05:41', dhuha: '06:10', dzuhur: '11:38', ashar: '14:57',
            maghrib: '17:27', isya: '18:42',
          },
        },
      },
    });
    const client = new SholatClient(http);

    const jadwal = await client.getJadwalToday('eda80a3d5b344bc40f3bc04f65b7a357');

    assert.equal(
      http.requests[0],
      `${BASE}sholat/jadwal/eda80a3d5b344bc40f3bc04f65b7a357/today`,
    );
    assert.equal(jadwal.kabko, 'KOTA KEDIRI');
    assert.equal(jadwal.prov, 'JAWA TIMUR');
    const entry = jadwal.jadwal['2026-08-13'];
    assert.ok(entry, 'today entry present');
    assert.equal(entry.subuh, '04:23');
    assert.equal(entry.maghrib, '17:27');
  });

  test('getJadwalByDate encodes city id and date into the path', async () => {
    const http = new MockHttpBackend().enqueueJson(200, {
      status: true,
      message: 'success',
      data: {
        id: 'eda80a3d5b344bc40f3bc04f65b7a357',
        kabko: 'KOTA KEDIRI',
        prov: 'JAWA TIMUR',
        jadwal: {
          '2026-08-14': {
            tanggal: 'Jumat, 14/08/2026', imsak: '04:13', subuh: '04:23',
            terbit: '05:41', dhuha: '06:10', dzuhur: '11:38', ashar: '14:57',
            maghrib: '17:27', isya: '18:42',
          },
        },
      },
    });
    const client = new SholatClient(http);

    const jadwal = await client.getJadwalByDate('eda80a3d5b344bc40f3bc04f65b7a357', '2026-08-14');

    assert.equal(
      http.requests[0],
      `${BASE}sholat/jadwal/eda80a3d5b344bc40f3bc04f65b7a357/2026-08-14`,
    );
    const entry = jadwal.jadwal['2026-08-14'];
    assert.ok(entry, 'tomorrow entry present');
    assert.equal(entry.subuh, '04:23');
  });
});

describe('SholatClient — error handling', () => {
  test('non-200 status throws SholatError with the status code', async () => {
    const http = new MockHttpBackend().enqueue({ status: 404, body: '{"status":false,"message":"Data tidak ditemukan."}' });
    const client = new SholatClient(http);

    await assert.rejects(
      () => client.getJadwalToday('bogus-id'),
      (err: unknown) => {
        assert.ok(err instanceof SholatError, 'SholatError');
        assert.equal((err as SholatError).status, 404);
        assert.match((err as Error).message, /-> 404/);
        return true;
      },
    );
  });

  test('status 0 (connection failure) is surfaced as SholatError status 0', async () => {
    const http = new MockHttpBackend().enqueue({ status: 0, body: '' });
    const client = new SholatClient(http);

    await assert.rejects(
      () => client.getInfo(),
      (err: unknown) => {
        assert.ok(err instanceof SholatError);
        assert.equal((err as SholatError).status, 0);
        return true;
      },
    );
  });

  test('empty 200 body throws SholatError status 0', async () => {
    const http = new MockHttpBackend().enqueue({ status: 200, body: '' });
    const client = new SholatClient(http);

    await assert.rejects(
      () => client.getInfo(),
      (err: unknown) => {
        assert.ok(err instanceof SholatError);
        assert.equal((err as SholatError).status, 0);
        assert.match((err as Error).message, /empty response/);
        return true;
      },
    );
  });

  test('invalid JSON body throws SholatError status 0', async () => {
    const http = new MockHttpBackend().enqueue({ status: 200, body: 'not json{' });
    const client = new SholatClient(http);

    await assert.rejects(
      () => client.getAllCities(),
      (err: unknown) => {
        assert.ok(err instanceof SholatError);
        assert.equal((err as SholatError).status, 0);
        assert.match((err as Error).message, /invalid JSON/);
        return true;
      },
    );
  });

  test('status: false in a 200 body throws a plain Error (API-level rejection)', async () => {
    const http = new MockHttpBackend().enqueueJson(200, {
      status: false,
      message: 'Data tidak ditemukan.',
      data: null,
    });
    const client = new SholatClient(http);

    await assert.rejects(
      () => client.findCities('zzz'),
      (err: unknown) => {
        // assertStatus throws a generic Error, not SholatError — this is the
        // existing behaviour; documented here so a change is caught.
        assert.ok(err instanceof Error);
        assert.ok(!(err instanceof SholatError), 'assertStatus uses plain Error');
        assert.match((err as Error).message, /Data tidak ditemukan/);
        return true;
      },
    );
  });
});

describe('SholatClient — backend interaction', () => {
  test('a single client instance reuses the injected backend across calls', async () => {
    const http = new MockHttpBackend()
      .enqueueJson(200, { status: true, message: 'ok', data: [] })
      .enqueueJson(200, { status: true, message: 'ok', data: [] });
    const client = new SholatClient(http);

    await client.getAllCities();
    await client.getAllCities();

    assert.equal(http.requests.length, 2);
  });

  test('throws if the backend queue is exhausted (unexpected extra request)', async () => {
    const http = new MockHttpBackend(); // no responses queued
    const client = new SholatClient(http);

    await assert.rejects(
      () => client.getInfo(),
      /no queued response/,
    );
  });
});