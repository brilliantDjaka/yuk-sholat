// Sholat API client — typed per docs/sholat-api.md
// Base URL: https://api.myquran.com/v3/
//
// This module is pure TypeScript (no `gi://` imports) so it can be loaded
// by Node for unit tests. The libsoup HTTP backend lives in
// `./soup-backend.ts` and is wired in at runtime by `extension.ts` /
// `prefs.ts` via `new SholatClient(new SoupHttpBackend())`.
//
// GJS (SpiderMonkey) in GNOME Shell 50+ does NOT expose a global `fetch`,
// so runtime uses libsoup 3 (gi://Soup) — see `soup-backend.ts`. Tests
// inject a fetch-based backend instead.

const BASE_URL = 'https://api.myquran.com/v3/';

/** Result of a single HTTP GET returned by an `HttpBackend`. */
export interface HttpResponse {
  status: number;
  body: string;
}

/**
 * Pluggable HTTP transport. The default implementation uses libsoup 3
 * (see `SoupHttpBackend` below). Tests inject a fetch-based implementation
 * instead, so the real `SholatClient` logic can be exercised without GJS.
 */
export interface HttpBackend {
  get(url: string): Promise<HttpResponse>;
}

export interface SholatInfo {
  name: string;
  desc: string;
  lang: string;
  last_update: string;
  source: string;
}

export interface Location {
  id: string;
  lokasi: string;
}

export interface JadwalEntry {
  tanggal: string;
  imsak: string;
  subuh: string;
  terbit: string;
  dhuha: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
}

export interface JadwalData {
  id: string;
  kabko: string;
  prov: string;
  jadwal: Record<string, JadwalEntry>;
}

interface SholatInfoResponse {
  status: boolean;
  message: string;
  data: SholatInfo;
}

interface LocationsResponse {
  status: boolean;
  message: string;
  data: Location[];
}

interface JadwalResponse {
  status: boolean;
  message: string;
  data: JadwalData;
}

function assertStatus<T>(body: { status: boolean; message: string; data: T }): T {
  if (!body.status) {
    throw new Error(`sholat API error: ${body.message}`);
  }
  return body.data;
}

export class SholatError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'SholatError';
    this.status = status;
  }
}

async function httpGetJson<T>(backend: HttpBackend, url: string): Promise<T> {
  const { status, body } = await backend.get(url);

  // 200 == Soup.Status.OK. Use the literal so this module's logic is
  // testable without `gi://Soup` (tests inject a fetch-based backend).
  if (status !== 200) {
    // 0 => no HTTP response (DNS/connection failure). Keep status for callers.
    throw new SholatError(`sholat: GET ${url} -> ${status}`, status);
  }

  if (!body) {
    throw new SholatError(`sholat: GET ${url} -> empty response`, 0);
  }

  try {
    return JSON.parse(body) as T;
  } catch {
    throw new SholatError(`sholat: GET ${url} -> invalid JSON`, 0);
  }
}

export class SholatClient {
  private _base: string = BASE_URL;
  private _http: HttpBackend;

  /**
   * @param http HTTP transport. Runtime code passes a `SoupHttpBackend`
   *   (from `./soup-backend.ts`); tests pass a `MockHttpBackend` or
   *   `FetchHttpBackend` (from `test/lib/http.ts`).
   */
  constructor(http: HttpBackend) {
    this._http = http;
  }

  async getInfo(): Promise<SholatInfo> {
    const url = `${this._base}sholat`;
    const body = await httpGetJson<SholatInfoResponse>(this._http, url);
    return assertStatus(body);
  }

  async findCities(keyword: string): Promise<Location[]> {
    const url = `${this._base}sholat/kabkota/cari/${encodeURIComponent(keyword)}`;
    const body = await httpGetJson<LocationsResponse>(this._http, url);
    return assertStatus(body);
  }

  async getAllCities(): Promise<Location[]> {
    const url = `${this._base}sholat/kabkota/semua`;
    const body = await httpGetJson<LocationsResponse>(this._http, url);
    return assertStatus(body);
  }

  async getJadwalToday(id: string): Promise<JadwalData> {
    const url = `${this._base}sholat/jadwal/${encodeURIComponent(id)}/today`;
    const body = await httpGetJson<JadwalResponse>(this._http, url);
    return assertStatus(body);
  }

  /**
   * Fetch a single day's schedule. `date` must be `YYYY-MM-DD` (local).
   * Used to show tomorrow's Fajr after today's Isya has passed.
   */
  async getJadwalByDate(id: string, date: string): Promise<JadwalData> {
    const url = `${this._base}sholat/jadwal/${encodeURIComponent(id)}/${date}`;
    const body = await httpGetJson<JadwalResponse>(this._http, url);
    return assertStatus(body);
  }
}