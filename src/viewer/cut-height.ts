import type { ViewMode } from './types.ts';

export const AUTO_CUT_HEIGHT = 0.3;
export const UNCLIPPED_CUT_HEIGHT = 10;
export const DEFAULT_CUT_HEIGHT = 1.05;
export const MIN_CUT_HEIGHT = 0.3;
export const MAX_CUT_HEIGHT = 2.7;
export const CUT_HEIGHT_STEP = 0.05;

export function normalizeCutHeight(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CUT_HEIGHT;
  return Math.round(Math.max(MIN_CUT_HEIGHT, Math.min(MAX_CUT_HEIGHT, value)) * 20) / 20;
}

export const effectiveCutHeight = (mode: ViewMode, value: number) =>
  mode === 'cut'
    ? normalizeCutHeight(value)
    : mode === 'auto' || mode === 'low'
      ? AUTO_CUT_HEIGHT
      : DEFAULT_CUT_HEIGHT;

export const formatCutHeight = (value: number) => value.toFixed(2).replace('.', ',');

export const CLIPPED_GROUPS = new Set(['walls', 'windows', 'doors', 'furniture']);

// These surfaces are encoded as furniture in the export but belong to the walls.
const wallFinishes = new Set([
  'main-west',
  'main-north',
  'main-east',
  'ensuite-south',
  'ensuite-west',
  'ensuite-east',
  'ensuite-north',
  'ensuite-blocks',
  'kitchen-backsplash-main',
  'kitchen-backsplash-return',
  'projector-screen',
  'lounge-reveal',
  'dining-reveal',
  'lounge-shade',
  'dining-shade',
  'bedroom-curtains',
]);
export function isClipped(part: { group: string; measurementId?: string }, mode: ViewMode) {
  if (mode === 'low')
    return (
      part.group === 'walls' ||
      part.group === 'windows' ||
      part.group === 'doors' ||
      wallFinishes.has(part.measurementId ?? '')
    );
  return (mode === 'cut' || mode === 'top') && CLIPPED_GROUPS.has(part.group);
}
