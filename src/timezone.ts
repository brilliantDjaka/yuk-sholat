// Timezone-aware date/time helpers using Intl. Pure TypeScript (no GI
// imports): works in Node tests and in GJS (which ships Intl in SpiderMonkey).

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

const DAY_NAMES = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;

const timeFormatters = new Map<string, Intl.DateTimeFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function getTimeFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = timeFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      numberingSystem: 'latn',
    });
    timeFormatters.set(timeZone, formatter);
  }
  return formatter;
}

function getDateFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = dateFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dateFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Format an absolute unix timestamp as HH:MM in the given IANA timezone. */
export function formatTimeInZone(unixSeconds: number, timeZone: string): string {
  return getTimeFormatter(timeZone).format(new Date(unixSeconds * 1000));
}

/** Resolve the local calendar date of an absolute unix timestamp in a timezone. */
export function datePartsInZone(unixSeconds: number, timeZone: string): CalendarDate {
  const parts = getDateFormatter(timeZone).formatToParts(new Date(unixSeconds * 1000));
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') values[part.type] = part.value;
  }
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
}

/** Add whole calendar days to a date, using UTC math to avoid DST shifts. */
export function addDays(date: CalendarDate, days: number): CalendarDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** Indonesian day name used by the schedule header (translated by i18n). */
export function dayNameForDate(date: CalendarDate): string {
  const weekday = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
  return DAY_NAMES[weekday] ?? 'Ahad';
}

/** `Senin, 17/08/2026` — matches the header format `formatTanggal` expects. */
export function formatTanggalKey(date: CalendarDate): string {
  const dd = String(date.day).padStart(2, '0');
  const mm = String(date.month).padStart(2, '0');
  return `${dayNameForDate(date)}, ${dd}/${mm}/${date.year}`;
}
