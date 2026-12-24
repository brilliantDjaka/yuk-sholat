// Generates src/data/cities.json from the GeoNames cities5000 dump.
//
// This is a maintainer-only script: it downloads the public GeoNames export,
// compacts it, and writes the dataset that ships inside the extension. The
// extension itself never touches the network.
//
// Usage: node scripts/generate-cities.mjs
//
// GeoNames data is licensed under CC BY 4.0 — see src/data/README.md.

import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const BASE_URL = 'https://download.geonames.org/export/dump/';
const OUT_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'cities.json');

async function fetchText(name) {
  const res = await fetch(`${BASE_URL}${name}`);
  if (!res.ok) throw new Error(`GET ${name}: HTTP ${res.status}`);
  return await res.text();
}

async function fetchBuffer(name) {
  const res = await fetch(`${BASE_URL}${name}`);
  if (!res.ok) throw new Error(`GET ${name}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Extract the first entry whose name ends with `suffix` from a ZIP buffer. */
function readZipEntry(buf, suffix) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new Error('ZIP: end of central directory not found');

  const entryCount = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);

  for (let i = 0; i < entryCount; i++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) throw new Error('ZIP: bad central directory entry');
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const nameLength = buf.readUInt16LE(offset + 28);
    const extraLength = buf.readUInt16LE(offset + 30);
    const commentLength = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');

    if (name.endsWith(suffix)) {
      const localNameLength = buf.readUInt16LE(localOffset + 26);
      const localExtraLength = buf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = buf.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return compressed.toString('utf8');
      if (method === 8) return zlib.inflateRawSync(compressed).toString('utf8');
      throw new Error(`ZIP: unsupported compression method ${method}`);
    }

    offset += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error(`ZIP: no entry ending in ${suffix}`);
}

function countryDisplayName(code, locale, fallback) {
  try {
    const names = new Intl.DisplayNames([locale], { type: 'region' });
    const name = names.of(code);
    if (name && name !== code) return name;
  } catch {
    // Intl.DisplayNames is not guaranteed in every Node build.
  }
  return fallback;
}

const [citiesZip, admin1Txt, countryInfoTxt] = await Promise.all([
  fetchBuffer('cities5000.zip'),
  fetchText('admin1CodesASCII.txt'),
  fetchText('countryInfo.txt'),
]);

const countryNames = new Map();
for (const line of countryInfoTxt.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const cols = line.split('\t');
  const code = cols[0];
  const name = cols[4];
  if (code && name) countryNames.set(code, name);
}

const admin1Names = new Map();
for (const line of admin1Txt.split('\n')) {
  if (!line) continue;
  const [code, name] = line.split('\t');
  if (code && name) admin1Names.set(code, name);
}

const citiesTxt = readZipEntry(citiesZip, '.txt');
const byCountry = new Map();
const timezoneSet = new Set();
const regionSets = new Map();

for (const line of citiesTxt.split('\n')) {
  if (!line) continue;
  const cols = line.split('\t');
  if (cols.length < 19) continue;

  const gid = Number(cols[0]);
  const name = cols[1];
  const asciiName = cols[2];
  const lat = Math.round(Number(cols[4]) * 10000) / 10000;
  const lon = Math.round(Number(cols[5]) * 10000) / 10000;
  const countryCode = cols[8];
  const admin1Code = cols[10];
  const population = Number(cols[14]) || 0;
  const timezone = cols[17];

  if (!gid || !name || !countryCode || !timezone) continue;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

  timezoneSet.add(timezone);

  const regionKey = `${countryCode}.${admin1Code}`;
  const regionName = admin1Code ? admin1Names.get(regionKey) : undefined;
  if (regionName) {
    if (!regionSets.has(countryCode)) regionSets.set(countryCode, new Map());
    regionSets.get(countryCode).set(admin1Code, regionName);
  }

  if (!byCountry.has(countryCode)) byCountry.set(countryCode, []);
  byCountry.get(countryCode).push({
    gid,
    name,
    asciiName: asciiName && asciiName !== name ? asciiName : '',
    lat,
    lon,
    timezone,
    region: regionName ? admin1Code : '',
    population,
  });
}

const timezones = [...timezoneSet].sort();
const timezoneIndex = new Map(timezones.map((tz, i) => [tz, i]));

const countries = [...byCountry.entries()].map(([code, cities]) => {
  const fallback = countryNames.get(code) ?? code;
  const nameEn = countryNames.get(code) ?? countryDisplayName(code, 'en', fallback);
  const nameId = countryDisplayName(code, 'id', nameEn);
  const regions = {};
  for (const [admin1, regionName] of [...(regionSets.get(code) ?? new Map()).entries()].sort(([a], [b]) => a.localeCompare(b))) {
    regions[admin1] = regionName;
  }

  cities.sort((a, b) => b.population - a.population || a.name.localeCompare(b.name));

  const cityRows = cities.map((city) => {
    const row = [city.gid, city.name, city.lat, city.lon, timezoneIndex.get(city.timezone), city.region];
    if (city.asciiName) row.push(city.asciiName);
    return row;
  });

  return [code, nameEn, nameId, regions, cityRows];
});

countries.sort((a, b) => a[1].localeCompare(b[1]));

const dataset = {
  source: 'GeoNames cities5000 (CC BY 4.0)',
  generated: new Date().toISOString().slice(0, 10),
  timezones,
  countries,
};

await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
await fs.writeFile(OUT_FILE, JSON.stringify(dataset));

const cityCount = countries.reduce((sum, c) => sum + c[4].length, 0);
const bytes = (await fs.stat(OUT_FILE)).size;
console.log(`wrote ${OUT_FILE}`);
console.log(`countries: ${countries.length}, cities: ${cityCount}, timezones: ${timezones.length}, size: ${(bytes / 1e6).toFixed(2)} MB`);
