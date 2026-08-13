// Sholat API client — typed per docs/sholat-api.md
// Base URL: https://api.myquran.com/v3/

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

export class SholatClient {
  private _base: string = BASE_URL;

  async getInfo(): Promise<SholatInfo> {
    const url = `${this._base}sholat`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`sholat: GET /sholat -> ${response.status} ${response.statusText}`);
    }
    const body = (await response.json()) as SholatInfoResponse;
    return assertStatus(body);
  }

  async findCities(keyword: string): Promise<Location[]> {
    const url = `${this._base}sholat/kabkota/cari/${encodeURIComponent(keyword)}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`sholat: findCities -> ${response.status} ${response.statusText}`);
    }
    const body = (await response.json()) as LocationsResponse;
    return assertStatus(body);
  }

  async getAllCities(): Promise<Location[]> {
    const url = `${this._base}sholat/kabkota/semua`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`sholat: getAllCities -> ${response.status} ${response.statusText}`);
    }
    const body = (await response.json()) as LocationsResponse;
    return assertStatus(body);
  }

  async getJadwalToday(id: string): Promise<JadwalData> {
    const url = `${this._base}sholat/jadwal/${encodeURIComponent(id)}/today`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`sholat: getJadwalToday -> ${response.status} ${response.statusText}`);
    }
    const body = (await response.json()) as JadwalResponse;
    return assertStatus(body);
  }
}
