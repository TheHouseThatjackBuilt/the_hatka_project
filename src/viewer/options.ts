import type { ViewerOptions, ViewMode } from './types.ts';
import { DEFAULT_CUT_HEIGHT } from './cut-height.ts';
import { DEFAULT_KITCHEN_COUNTER_HEIGHT } from '../model/kitchen-types.ts';
export { MIN_CUT_HEIGHT, MAX_CUT_HEIGHT, CUT_HEIGHT_STEP, formatCutHeight } from './cut-height.ts';

export const DEFAULT_VIEWER_OPTIONS: ViewerOptions = {
  cutHeight: DEFAULT_CUT_HEIGHT,
  performanceProfile: 'balanced',
  mode: 'auto',
  furnitureVisible: true,
  labelsVisible: true,
  panMode: false,
  measurementTool: 'off',
  kitchenHeight: DEFAULT_KITCHEN_COUNTER_HEIGHT,
};

export const PRIMARY_VIEW_MODES: { value: 'auto' | 'low' | 'full' | 'top'; label: string }[] = [
  { value: 'auto', label: 'Авто' },
  { value: 'low', label: 'Низкие' },
  { value: 'full', label: 'Полный' },
  { value: 'top', label: 'Сверху' },
];

export const VIEW_MODES: { value: ViewMode; label: string }[] = [
  { value: 'auto', label: 'Автосрез стен' },
  { value: 'low', label: 'Низкие стены' },
  { value: 'cut', label: '3D · разрез стен' },
  { value: 'full', label: '3D · стены 2,7 м' },
  { value: 'top', label: 'План сверху' },
];

export const MODE_TEXT: Record<ViewMode, string> = {
  low: 'Стены 0,30 м · мебель целиком',
  auto: 'Автосрез стен · потолки 2,70 м',
  cut: 'Потолки 2,70 м · разрез на 1,05 м',
  full: 'Стены 2,70 м · потолок скрыт',
  top: 'План сверху · масштаб в метрах',
};

export const isViewMode = (value: string): value is ViewMode =>
  VIEW_MODES.some((mode) => mode.value === value);
