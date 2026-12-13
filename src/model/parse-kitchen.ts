import type { ModelPart } from './types.ts';
import type { ModelKitchen } from './kitchen-types.ts';
import { isKitchenCounterHeight, KITCHEN_COUNTER_HEIGHTS } from './kitchen-types.ts';

export function isKitchen(value: unknown, parts: ModelPart[]): value is ModelKitchen {
  if (typeof value !== 'object' || value === null) return false;
  const kitchen = value as Partial<ModelKitchen>;
  return (
    kitchen.version === 1 &&
    isKitchenCounterHeight(kitchen.worktopHeight) &&
    parts.some((part) => part.kitchenHeightRule !== undefined) &&
    parts.every(
      (part) =>
        !part.kitchenHeightRule ||
        KITCHEN_COUNTER_HEIGHTS.every((height) => {
          const change = height - kitchen.worktopHeight!;
          const size =
            part.size[1] +
            (part.kitchenHeightRule === 'base'
              ? change
              : part.kitchenHeightRule === 'backsplash'
                ? -change
                : 0);
          return size > 0;
        }),
    )
  );
}
