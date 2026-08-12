// Sholat API client (skeleton) — typed per docs/sholat-api.md
// Base URL: https://api.myquran.com/v3/

const BASE_URL = 'https://api.myquran.com/v3/';

export interface SholatInfo {
  name: string;
  desc: string;
  lang: string;
  last_update: string;
  source: string;
}

interface SholatInfoResponse {
  status: boolean;
  message: string;
  data: SholatInfo;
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
    return body.data;
  }
}