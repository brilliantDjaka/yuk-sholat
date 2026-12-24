# City dataset

`cities.json` is generated from the [GeoNames](https://www.geonames.org/) `cities5000` dump and is bundled/installed with the extension for the offline Country → City picker.

- **Source:** <https://download.geonames.org/export/dump/cities5000.zip>
- **Admin regions:** `admin1CodesASCII.txt` from the same GeoNames export
- **Coverage:** cities with population > 5,000 (or administrative seats), ~70k places across 245 countries
- **License:** [Creative Commons Attribution 4.0 License](https://creativecommons.org/licenses/by/4.0/) — © GeoNames
- **Fields:** country code, localized country names, timezone dictionary, region map, and city rows `[geonameId, name, lat, lon, timezoneIndex, admin1Code, asciiName?]`

Do not edit `cities.json` by hand. Regenerate it with:

```bash
node scripts/generate-cities.mjs
```

The runtime never downloads city data; the JSON file is installed next to `prefs.js` by Meson.
