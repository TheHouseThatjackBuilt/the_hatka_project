import {
  DEFAULT_KITCHEN_COUNTER_HEIGHT,
  isKitchenCounterHeight,
  type KitchenCounterHeight,
} from '../model/kitchen-types.ts';

export { DEFAULT_KITCHEN_COUNTER_HEIGHT, isKitchenCounterHeight } from '../model/kitchen-types.ts';
export type { KitchenCounterHeight } from '../model/kitchen-types.ts';

export const KITCHEN_HEIGHT_STORAGE_KEY = 'hatka:kitchen-height:v1';

export function readKitchenHeight(storage: Pick<Storage, 'getItem'>): KitchenCounterHeight {
  try {
    const value: unknown = JSON.parse(storage.getItem(KITCHEN_HEIGHT_STORAGE_KEY) ?? 'null');
    if (isKitchenCounterHeight(value)) return value;
  } catch {
    // A blocked or malformed store must not prevent loading the apartment.
  }
  return DEFAULT_KITCHEN_COUNTER_HEIGHT;
}

export function writeKitchenHeight(
  storage: Pick<Storage, 'setItem'>,
  height: KitchenCounterHeight,
) {
  if (!isKitchenCounterHeight(height)) return;
  try {
    storage.setItem(KITCHEN_HEIGHT_STORAGE_KEY, JSON.stringify(height));
  } catch {
    // The active kitchen remains usable when persistent storage is unavailable.
  }
}
