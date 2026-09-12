// Shared pure helpers used by both the shell process (extension.ts) and the
// preferences process (prefs.ts). Must not import any GI libraries.

export type PanelPosition = 'left' | 'center' | 'right';

export const PANEL_POSITIONS = ['left', 'center', 'right'] as const;

export function normalizePanelPosition(value: string | undefined): PanelPosition {
  if (value === 'left' || value === 'center' || value === 'right') return value;
  return 'right';
}

export const NOTIFY_BEFORE_MINUTES_MIN = 1;
export const NOTIFY_BEFORE_MINUTES_MAX = 120;
export const NOTIFY_BEFORE_MINUTES_DEFAULT = 10;

export function clampNotifyBeforeMinutes(value: number): number {
  return Math.max(NOTIFY_BEFORE_MINUTES_MIN, Math.min(NOTIFY_BEFORE_MINUTES_MAX, value));
}
