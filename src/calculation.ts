// Offline prayer-time calculation powered by adhan-js. Pure TypeScript (no GI
// imports), so it runs under Node for tests and inside GJS at runtime.

import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PolarCircleResolution,
  PrayerTimes,
  Rounding,
} from 'adhan';

import type { PrayerKey } from './i18n.js';
import {
  resolveMadhab,
  resolveMethod,
  type CalcMethodId,
  type MadhabId,
  type MethodPresetId,
} from './methods.js';
import { formatTanggalKey, type CalendarDate } from './timezone.js';

export interface PrayerDayInput {
  latitude: number;
  longitude: number;
  countryCode: string;
  method: CalcMethodId;
  madhab: MadhabId;
  date: CalendarDate;
}

export interface PrayerDay {
  date: CalendarDate;
  /** `Kamis, 24/12/2026` — Indonesian weekday name, numeric date. */
  tanggal: string;
  /** Absolute unix seconds keyed by prayer name. */
  times: Record<PrayerKey, number>;
}

const IMSAK_BEFORE_FAJR_MINUTES = 10;
const DHUHA_ALTITUDE_DEGREES = 4.5;
const KEMENAG_DHUHA_IHTIYAT_MINUTES = 2;

function createMethodParameters(method: MethodPresetId): CalculationParameters {
  switch (method) {
    case 'kemenag': {
      // Kemenag RI: Fajr 20°, Isha 18°, Maghrib at 1° below the horizon,
      // ihtiyat offsets and round-up. Follows the upstream adhan-js proposal
      // (issue #263 / adhan-swift PR #106).
      const params = new CalculationParameters(null, 20, 18, 0, 1);
      params.rounding = Rounding.Up;
      params.adjustments = {
        fajr: 2,
        sunrise: -4,
        dhuhr: 3,
        asr: 2,
        maghrib: 2,
        isha: 2,
      };
      return params;
    }
    case 'malaysia': {
      // JAKIM: Fajr 18°, Isha 18°, sunrise -1, Dhuhr +1, round-up.
      const params = new CalculationParameters(null, 18, 18);
      params.rounding = Rounding.Up;
      params.adjustments = {
        fajr: 0,
        sunrise: -1,
        dhuhr: 1,
        asr: 0,
        maghrib: 0,
        isha: 0,
      };
      return params;
    }
    case 'singapore':
      return CalculationMethod.Singapore();
    case 'mwl':
      return CalculationMethod.MuslimWorldLeague();
    case 'egyptian':
      return CalculationMethod.Egyptian();
    case 'karachi':
      return CalculationMethod.Karachi();
    case 'umm_al_qura':
      return CalculationMethod.UmmAlQura();
    case 'dubai':
      return CalculationMethod.Dubai();
    case 'qatar':
      return CalculationMethod.Qatar();
    case 'kuwait':
      return CalculationMethod.Kuwait();
    case 'turkey':
      return CalculationMethod.Turkey();
    case 'tehran':
      return CalculationMethod.Tehran();
    case 'moonsighting':
      return CalculationMethod.MoonsightingCommittee();
    case 'isna':
      return CalculationMethod.NorthAmerica();
  }
}

function applyLocationRules(
  params: CalculationParameters,
  coordinates: Coordinates,
  madhab: 'shafi' | 'hanafi',
): void {
  params.madhab = madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.polarCircleResolution = PolarCircleResolution.AqrabBalad;
  if (params.method !== 'MoonsightingCommittee') {
    params.highLatitudeRule = HighLatitudeRule.recommended(coordinates);
  }
}

function validDate(date: unknown): Date | null {
  return date instanceof Date && Number.isFinite(date.getTime()) ? date : null;
}

function unixSeconds(date: Date): number {
  return Math.floor(date.getTime() / 1000);
}

export function computePrayerDay(input: PrayerDayInput): PrayerDay | null {
  const method = resolveMethod(input.countryCode, input.method);
  const madhab = resolveMadhab(input.countryCode, input.madhab);
  const coordinates = new Coordinates(input.latitude, input.longitude);
  // adhan reads the local Gregorian year/month/day from this Date. Noon
  // avoids DST edge cases on midnight transitions; the process timezone does
  // not affect the absolute UTC instants adhan returns.
  const date = new Date(input.date.year, input.date.month - 1, input.date.day, 12);

  const params = createMethodParameters(method);
  applyLocationRules(params, coordinates, madhab);
  const prayerTimes = new PrayerTimes(coordinates, date, params);

  const fajr = validDate(prayerTimes.fajr);
  const sunrise = validDate(prayerTimes.sunrise);
  const dhuhr = validDate(prayerTimes.dhuhr);
  const asr = validDate(prayerTimes.asr);
  const maghrib = validDate(prayerTimes.maghrib);
  const isha = validDate(prayerTimes.isha);

  // Dhuha starts when the sun reaches 4.5° above the horizon. Reusing adhan
  // with a negative Fajr angle yields that pre-transit altitude; Kemenag adds
  // a 2-minute ihtiyat margin.
  const dhuhaParams = new CalculationParameters(null, -DHUHA_ALTITUDE_DEGREES, 0);
  dhuhaParams.rounding = params.rounding;
  dhuhaParams.polarCircleResolution = PolarCircleResolution.AqrabBalad;
  dhuhaParams.adjustments.fajr = method === 'kemenag' ? KEMENAG_DHUHA_IHTIYAT_MINUTES : 0;
  const dhuha = validDate(new PrayerTimes(coordinates, date, dhuhaParams).fajr);

  if (!fajr || !sunrise || !dhuhr || !asr || !maghrib || !isha || !dhuha) return null;

  const imsak = new Date(fajr.getTime() - IMSAK_BEFORE_FAJR_MINUTES * 60 * 1000);

  return {
    date: input.date,
    tanggal: formatTanggalKey(input.date),
    times: {
      imsak: unixSeconds(imsak),
      subuh: unixSeconds(fajr),
      terbit: unixSeconds(sunrise),
      dhuha: unixSeconds(dhuha),
      dzuhur: unixSeconds(dhuhr),
      ashar: unixSeconds(asr),
      maghrib: unixSeconds(maghrib),
      isya: unixSeconds(isha),
    },
  };
}
