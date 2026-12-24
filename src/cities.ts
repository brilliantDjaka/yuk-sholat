// Bundled GeoNames cities5000 index for the Country -> City picker. Pure
// TypeScript (no GI imports): tests load the dataset from disk while prefs
// reads the installed cities.json via GLib.

import type { Lang } from './i18n.js';

export type CityRow = [number, string, number, number, number, string, string?];
export type CountryRow = [string, string, string, Record<string, string>, CityRow[]];

export interface CityDataset {
  source: string;
  generated: string;
  timezones: string[];
  countries: CountryRow[];
}

export interface CountryInfo {
  code: string;
  nameEn: string;
  nameId: string;
}

export interface CityInfo {
  id: string;
  name: string;
  asciiName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  regionName: string;
}

export function parseCityDataset(text: string): CityDataset {
  const data = JSON.parse(text) as CityDataset;
  if (!data || !Array.isArray(data.timezones) || !Array.isArray(data.countries)) {
    throw new Error('Invalid city dataset');
  }
  return data;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function countryName(country: CountryRow, lang: Lang): string {
  return lang === 'id' ? country[2] || country[1] : country[1] || country[2];
}

export function getCountries(dataset: CityDataset, lang: Lang): CountryInfo[] {
  const result = dataset.countries.map((country) => ({
    code: country[0],
    nameEn: country[1],
    nameId: country[2],
  }));
  result.sort((a, b) => {
    const left = lang === 'id' ? a.nameId || a.nameEn : a.nameEn || a.nameId;
    const right = lang === 'id' ? b.nameId || b.nameEn : b.nameEn || b.nameId;
    return left.localeCompare(right, lang === 'id' ? 'id' : 'en');
  });
  return result;
}

export function getCountryName(dataset: CityDataset, code: string, lang: Lang): string {
  const country = dataset.countries.find((entry) => entry[0] === code);
  return country ? countryName(country, lang) : code;
}

function cityInfo(dataset: CityDataset, country: CountryRow, row: CityRow): CityInfo {
  const region = country[3][row[5]] ?? '';
  return {
    id: String(row[0]),
    name: row[1],
    asciiName: row[6] ?? '',
    latitude: row[2],
    longitude: row[3],
    timezone: dataset.timezones[row[4]] ?? 'UTC',
    regionName: region,
  };
}

export function searchCities(
  dataset: CityDataset,
  countryCode: string,
  query: string,
  limit = 100,
): CityInfo[] {
  const country = dataset.countries.find((entry) => entry[0] === countryCode);
  if (!country) return [];

  const tokens = normalizeSearch(query.trim()).split(/\s+/).filter(Boolean);
  const results: CityInfo[] = [];
  for (const row of country[4]) {
    if (tokens.length > 0) {
      const haystack = normalizeSearch(`${row[1]} ${row[6] ?? ''} ${country[3][row[5]] ?? ''}`);
      if (!tokens.every((token) => haystack.includes(token))) continue;
    }
    results.push(cityInfo(dataset, country, row));
    if (results.length >= limit) break;
  }
  return results;
}

export function getCityById(dataset: CityDataset, countryCode: string, cityId: string): CityInfo | null {
  const country = dataset.countries.find((entry) => entry[0] === countryCode);
  if (!country) return null;
  const row = country[4].find((entry) => String(entry[0]) === cityId);
  return row ? cityInfo(dataset, country, row) : null;
}
