// Sholat API client — typed per docs/sholat-api.md
// Base URL: https://api.myquran.com/v3/
//
// GJS (SpiderMonkey) in GNOME Shell 50 does NOT expose a global `fetch`,
// so we use libsoup 3 (gi://Soup) for HTTP, which is always available
// inside gnome-shell and in the preferences process.

import Soup from 'gi://Soup';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

const BASE_URL = 'https://api.myquran.com/v3/';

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

const decoder = new TextDecoder();

async function httpGetJson<T>(url: string): Promise<T> {
  const session = new Soup.Session();
  const msg = Soup.Message.new('GET', url);

  const bytes = await new Promise<GLib.Bytes>((resolve, reject) => {
    session.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, null, (_s: unknown, res: Gio.AsyncResult) => {
      try {
        resolve(session.send_and_read_finish(res));
      } catch (err) {
        reject(err);
      }
    });
  });

  if (msg.status_code !== Soup.Status.OK) {
    // 0 => no HTTP response (DNS/connection failure). Keep status for callers.
    const status = msg.status_code;
    throw new SholatError(`sholat: GET ${url} -> ${status}`, status);
  }

  const data = bytes.get_data();
  if (!data) {
    throw new SholatError(`sholat: GET ${url} -> empty response`, 0);
  }
  const text = decoder.decode(data);
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new SholatError(`sholat: GET ${url} -> invalid JSON`, 0);
  }
}

export class SholatClient {
  private _base: string = BASE_URL;

  async getInfo(): Promise<SholatInfo> {
    const url = `${this._base}sholat`;
    const body = await httpGetJson<SholatInfoResponse>(url);
    return assertStatus(body);
  }

  async findCities(keyword: string): Promise<Location[]> {
    const url = `${this._base}sholat/kabkota/cari/${encodeURIComponent(keyword)}`;
    const body = await httpGetJson<LocationsResponse>(url);
    return assertStatus(body);
  }

  async getAllCities(): Promise<Location[]> {
    const url = `${this._base}sholat/kabkota/semua`;
    const body = await httpGetJson<LocationsResponse>(url);
    return assertStatus(body);
  }

  async getJadwalToday(id: string): Promise<JadwalData> {
    const url = `${this._base}sholat/jadwal/${encodeURIComponent(id)}/today`;
    const body = await httpGetJson<JadwalResponse>(url);
    return assertStatus(body);
  }
}

void Gio;