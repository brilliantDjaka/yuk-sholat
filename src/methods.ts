// Calculation method metadata and country defaults. Pure TypeScript (no GI
// imports) so both the extension and preferences processes, plus Node tests,
// can share it without pulling in adhan or GJS.

export type MethodPresetId =
  | 'kemenag'
  | 'malaysia'
  | 'singapore'
  | 'mwl'
  | 'egyptian'
  | 'karachi'
  | 'umm_al_qura'
  | 'dubai'
  | 'qatar'
  | 'kuwait'
  | 'turkey'
  | 'tehran'
  | 'moonsighting'
  | 'isna';

export type CalcMethodId = 'auto' | MethodPresetId;
export type ResolvedMadhab = 'shafi' | 'hanafi';
export type MadhabId = 'auto' | ResolvedMadhab;

export interface Choice<T extends string> {
  id: T;
  label: string;
}

export const METHOD_CHOICES: readonly Choice<CalcMethodId>[] = [
  { id: 'auto', label: 'Auto (by country)' },
  { id: 'kemenag', label: 'Kemenag (Indonesia)' },
  { id: 'malaysia', label: 'Malaysia (JAKIM)' },
  { id: 'singapore', label: 'Singapore (MUIS)' },
  { id: 'mwl', label: 'Muslim World League (MWL)' },
  { id: 'egyptian', label: 'Egyptian General Authority' },
  { id: 'karachi', label: 'University of Islamic Sciences, Karachi' },
  { id: 'umm_al_qura', label: 'Umm al-Qura, Makkah' },
  { id: 'dubai', label: 'Dubai' },
  { id: 'qatar', label: 'Qatar' },
  { id: 'kuwait', label: 'Kuwait' },
  { id: 'turkey', label: 'Turkey (Diyanet approximation)' },
  { id: 'tehran', label: 'Institute of Geophysics, Tehran' },
  { id: 'moonsighting', label: 'Moonsighting Committee' },
  { id: 'isna', label: 'North America (ISNA)' },
];

export const MADHAB_CHOICES: readonly Choice<MadhabId>[] = [
  { id: 'auto', label: 'Auto (by country)' },
  { id: 'shafi', label: "Shafi'i" },
  { id: 'hanafi', label: 'Hanafi' },
];

const METHOD_LABELS: Record<MethodPresetId, string> = {
  kemenag: 'Kemenag (Indonesia)',
  malaysia: 'Malaysia (JAKIM)',
  singapore: 'Singapore (MUIS)',
  mwl: 'Muslim World League (MWL)',
  egyptian: 'Egyptian General Authority',
  karachi: 'University of Islamic Sciences, Karachi',
  umm_al_qura: 'Umm al-Qura, Makkah',
  dubai: 'Dubai',
  qatar: 'Qatar',
  kuwait: 'Kuwait',
  turkey: 'Turkey (Diyanet approximation)',
  tehran: 'Institute of Geophysics, Tehran',
  moonsighting: 'Moonsighting Committee',
  isna: 'North America (ISNA)',
};

const VALID_METHOD_IDS = new Set<string>(METHOD_CHOICES.map((choice) => choice.id));
const VALID_MADHAB_IDS = new Set<string>(MADHAB_CHOICES.map((choice) => choice.id));

const METHOD_BY_COUNTRY: Record<string, MethodPresetId> = {
  ID: 'kemenag',
  MY: 'malaysia',
  SG: 'singapore',
  BN: 'singapore',
  SA: 'umm_al_qura',
  AE: 'dubai',
  QA: 'qatar',
  KW: 'kuwait',
  EG: 'egyptian',
  TR: 'turkey',
  IR: 'tehran',
  US: 'moonsighting',
  CA: 'moonsighting',
  GB: 'moonsighting',
  PK: 'karachi',
  IN: 'karachi',
  BD: 'karachi',
  AF: 'karachi',
  LK: 'karachi',
};

const HANAFI_COUNTRIES = new Set(['PK', 'IN', 'BD', 'AF', 'TR']);

export function normalizeCalcMethod(value: string): CalcMethodId {
  return VALID_METHOD_IDS.has(value) ? (value as CalcMethodId) : 'auto';
}

export function normalizeMadhab(value: string): MadhabId {
  return VALID_MADHAB_IDS.has(value) ? (value as MadhabId) : 'auto';
}

export function resolveMethod(countryCode: string, override: CalcMethodId): MethodPresetId {
  if (override !== 'auto') return override;
  return METHOD_BY_COUNTRY[countryCode.toUpperCase()] ?? 'mwl';
}

export function resolveMadhab(countryCode: string, override: MadhabId): ResolvedMadhab {
  if (override !== 'auto') return override;
  return HANAFI_COUNTRIES.has(countryCode.toUpperCase()) ? 'hanafi' : 'shafi';
}

export function methodLabel(id: MethodPresetId): string {
  return METHOD_LABELS[id];
}

export function madhabLabel(id: ResolvedMadhab): string {
  return id === 'hanafi' ? 'Hanafi' : "Shafi'i";
}
