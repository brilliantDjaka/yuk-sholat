import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  getCityById,
  getCountries,
  getCountryName,
  parseCityDataset,
  searchCities,
  type CityDataset,
} from '../../src/cities.js';

const datasetText = fs.readFileSync('src/data/cities.json', 'utf-8');
const dataset: CityDataset = parseCityDataset(datasetText);

describe('cities — dataset', () => {
  test('loads all countries and timezones', () => {
    assert.ok(dataset.countries.length > 240);
    assert.ok(dataset.timezones.length > 300);
  });

  test('rejects malformed datasets', () => {
    assert.throws(() => parseCityDataset('{}'));
    assert.throws(() => parseCityDataset('{"timezones":[],"countries":{}}'));
  });
});

describe('cities — countries', () => {
  test('country names follow the language', () => {
    assert.equal(getCountryName(dataset, 'ID', 'en'), 'Indonesia');
    assert.equal(getCountryName(dataset, 'ID', 'id'), 'Indonesia');
    assert.equal(getCountryName(dataset, 'SA', 'en'), 'Saudi Arabia');
    assert.equal(getCountryName(dataset, 'SA', 'id'), 'Arab Saudi');
  });

  test('unknown country returns its code', () => {
    assert.equal(getCountryName(dataset, 'ZZ', 'en'), 'ZZ');
  });

  test('country list is sorted by localized name', () => {
    const en = getCountries(dataset, 'en');
    assert.ok(en.length > 240);
    for (let i = 1; i < en.length; i++) {
      assert.ok(
        en[i - 1].nameEn.localeCompare(en[i].nameEn, 'en') <= 0,
        `en order broken at ${en[i - 1].nameEn} > ${en[i].nameEn}`,
      );
    }
    const id = getCountries(dataset, 'id');
    assert.equal(id.find((country) => country.code === 'SA')?.nameId, 'Arab Saudi');
  });
});

describe('cities — search', () => {
  test('empty query lists largest cities first', () => {
    const cities = searchCities(dataset, 'ID', '', 10);
    assert.equal(cities.length, 10);
    assert.equal(cities[0]?.name, 'Jakarta');
    assert.equal(cities[0]?.timezone, 'Asia/Jakarta');
    assert.equal(cities[0]?.regionName, 'Jakarta');
  });

  test('filters by city name', () => {
    const cities = searchCities(dataset, 'ID', 'surabaya');
    assert.ok(cities.length > 0);
    assert.equal(cities[0]?.name, 'Surabaya');
    assert.ok(cities.every((city) => city.name.toLowerCase().includes('surabaya')));
  });

  test('matches diacritics and ASCII names', () => {
    const izmir = searchCities(dataset, 'TR', 'izmir');
    assert.ok(izmir.some((city) => city.name === 'İzmir'));
  });

  test('query does not leak across countries', () => {
    assert.equal(searchCities(dataset, 'ID', 'new york').length, 0);
    const us = searchCities(dataset, 'US', 'new york');
    assert.ok(us.some((city) => city.name === 'New York City'));
  });

  test('respects the result limit', () => {
    assert.equal(searchCities(dataset, 'US', '', 5).length, 5);
  });

  test('unknown country returns no cities', () => {
    assert.deepEqual(searchCities(dataset, 'ZZ', 'jakarta'), []);
  });
});

describe('cities — lookup by id', () => {
  test('finds a city and carries coordinates, timezone, and region', () => {
    const city = getCityById(dataset, 'ID', '1642911');
    assert.ok(city);
    assert.equal(city.name, 'Jakarta');
    assert.equal(city.latitude, -6.2146);
    assert.equal(city.longitude, 106.8451);
    assert.equal(city.timezone, 'Asia/Jakarta');
    assert.equal(city.regionName, 'Jakarta');
  });

  test('returns null for unknown city or country', () => {
    assert.equal(getCityById(dataset, 'ID', '999999999'), null);
    assert.equal(getCityById(dataset, 'ZZ', '1642911'), null);
  });
});
