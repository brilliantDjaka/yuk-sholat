# Offline prayer-time calculation

Yuk Sholat computes prayer times on the device with [adhan-js](https://github.com/batoulapps/adhan-js) (MIT). There are no HTTP requests at runtime and no API keys.

## Inputs

The extension reads the selected location and calculation settings from GSettings:

| Key | Meaning |
| --- | --- |
| `country-code` | ISO 3166-1 alpha-2 code (used for default method/madhab) |
| `location-id` | GeoNames ID of the selected city |
| `location-name` | Display name in the menu header |
| `latitude`, `longitude` | WGS84 decimal degrees |
| `timezone` | IANA timezone identifier (e.g. `Asia/Jakarta`) |
| `calc-method` | `auto` or a preset ID (`kemenag`, `malaysia`, `singapore`, `mwl`, `egyptian`, `karachi`, `umm_al_qura`, `dubai`, `qatar`, `kuwait`, `turkey`, `tehran`, `moonsighting`, `isna`) |
| `madhab` | `auto`, `shafi`, or `hanafi` |

## Calculation methods

`src/methods.ts` resolves the method from the country unless the user overrides it:

| Country | Default method | Default madhab |
| --- | --- | --- |
| Indonesia (ID) | Kemenag (custom preset) | Shafi'i |
| Malaysia (MY) | Malaysia (JAKIM custom preset) | Shafi'i |
| Singapore (SG), Brunei (BN) | Singapore (MUIS) | Shafi'i |
| Saudi Arabia (SA) | Umm al-Qura | Shafi'i |
| UAE (AE) | Dubai | Shafi'i |
| Qatar (QA), Kuwait (KW) | Qatar / Kuwait | Shafi'i |
| Egypt (EG) | Egyptian General Authority | Shafi'i |
| Turkey (TR) | Turkey (Diyanet approximation) | Hanafi |
| Iran (IR) | Tehran | Shafi'i |
| US, CA, GB | Moonsighting Committee | Shafi'i |
| Pakistan, India, Bangladesh, Afghanistan, Sri Lanka | Karachi | Hanafi except Sri Lanka (Shafi'i) |
| Everywhere else | Muslim World League (MWL) | Shafi'i |

Presets come from adhan-js `CalculationMethod` except:

- **Kemenag (Indonesia)** — follows the upstream adhan-js proposal (issue #263 / adhan-swift PR #106): Fajr 20°, Isha 18°, `maghribAngle = 1`, `Rounding.Up`, adjustments `fajr +2, sunrise −4, dhuhr +3, asr +2, maghrib +2, isha +2`. Dhuha adds a further +2-minute ihtiyat.
- **Malaysia (JAKIM)** — Fajr 18°, Isha 18°, `Rounding.Up`, adjustments `sunrise −1, dhuhr +1`.

All presets use `polarCircleResolution = AqrabBalad` and adhan's recommended high-latitude rule (except Moonsighting Committee).

## Madhab

The madhab setting only changes **Asr**:

- **Shafi'i** — shadow length = object height + noon shadow (earlier Asr).
- **Hanafi** — shadow length = 2× object height + noon shadow (later Asr).

## Derived times

- **Imsak** = Fajr − 10 minutes.
- **Terbit** = adhan `sunrise`.
- **Dhuha** = sun altitude +4.5° above the horizon (computed by running adhan with `fajrAngle = -4.5`), with +2 minutes ihtiyat for Kemenag.
- **Subuh / Dzuhur / Ashar / Maghrib / Isya** come directly from adhan.

## Timezones and dates

adhan-js returns absolute instants (`Date` objects), independent of the device timezone. `src/timezone.ts` uses `Intl.DateTimeFormat` to:

- resolve "today" in the selected city's timezone (`datePartsInZone`),
- format `HH:MM` for display (`formatTimeInZone`),
- add calendar days without DST drift (`addDays`).

`PrayerMoment.timeUnix` keeps the absolute unix timestamp, so countdowns and notification scheduling stay correct even if the device timezone differs from the selected city.

## City dataset

`src/data/cities.json` is generated from GeoNames **cities5000** (70,272 places, 245 countries, 371 timezones) by `scripts/generate-cities.mjs`. It is read by `prefs.ts` only, from the installed extension directory (`this.path`), and is never bundled into the JS files. Data is licensed CC BY 4.0 — see `src/data/README.md`.

## Testing

Unit tests in `test/unit/calculation.test.ts`, `methods.test.ts`, `cities.test.ts`, `timezone.test.ts`, and `prayer.test.ts` cover presets, country defaults, madhab, timezone formatting, and city search. No test requires network or GJS.
