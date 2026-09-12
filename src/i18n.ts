import en from './locales/en.json' with { type: 'json' };
import id from './locales/id.json' with { type: 'json' };

export type Lang = 'en' | 'id';
export const LANG_EN: Lang = 'en';
export const LANG_ID: Lang = 'id';
export type PrayerKey = 'imsak' | 'subuh' | 'terbit' | 'dhuha' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya';

type Catalog = {
  prayers: Record<PrayerKey, string>;
  days: Record<string, string>;
  timer: { hour: string; minute: string; minutes: string };
  notifications: { at: string; before: string };
};

const CATALOG: Record<Lang, Catalog> = { en: en as Catalog, id: id as Catalog };

export function normalizeLang(s: string): Lang {
  return s === 'id' ? 'id' : 'en';
}

export function labelFor(key: PrayerKey, lang: Lang): string {
  return CATALOG[lang].prayers[key] ?? key;
}

export function formatTanggal(tanggal: string, lang: Lang): string {
  if (!tanggal) return tanggal;
  const idx = tanggal.indexOf(',');
  if (idx === -1) return tanggal;
  const dayRaw = tanggal.slice(0, idx).trim();
  const rest = tanggal.slice(idx + 1).trim();
  const localized = CATALOG[lang].days[dayRaw] ?? dayRaw;
  return `${localized}, ${rest}`;
}

export function formatDuration(totalSeconds: number, lang: Lang): string {
  const t = CATALOG[lang].timer;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) {
    return `${hours}${t.hour}:${minutes}${t.minute}`;
  }
  return `${minutes}${t.minutes}`;
}

export type NotificationKind = 'at' | 'before';

export function notificationBody(
  kind: NotificationKind,
  prayer: string,
  minutes: number,
  timeStr: string,
  lang: Lang,
): string {
  const n = CATALOG[lang].notifications;
  return n[kind]
    .replaceAll('{prayer}', prayer)
    .replaceAll('{minutes}', String(minutes))
    .replaceAll('{time}', timeStr);
}
