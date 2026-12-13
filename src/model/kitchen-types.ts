export const KITCHEN_COUNTER_HEIGHTS = [0.9, 0.95, 1] as const;
export type KitchenCounterHeight = (typeof KITCHEN_COUNTER_HEIGHTS)[number];
export const DEFAULT_KITCHEN_COUNTER_HEIGHT: KitchenCounterHeight = 0.95;

/** Base tops move, fittings translate, backsplash bottoms move below fixed upper cabinets. */
export type KitchenHeightRule = 'base' | 'lift' | 'backsplash';
export interface ModelKitchen {
  version: 1;
  worktopHeight: KitchenCounterHeight;
}
export function isKitchenCounterHeight(value: unknown): value is KitchenCounterHeight {
  return KITCHEN_COUNTER_HEIGHTS.some((height) => height === value);
}
