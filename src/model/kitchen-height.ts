import type { ApartmentModel, ModelPart, Vector3Tuple } from './types.ts';
import { isKitchenCounterHeight } from './kitchen-types.ts';

/** A height comparison, leaving source geometry, horizontal layout and GPU resources intact. */
export function withKitchenHeight(model: ApartmentModel, height: unknown): ApartmentModel {
  if (!model.kitchen || !isKitchenCounterHeight(height) || height === model.kitchen.worktopHeight)
    return model;
  const delta = height - model.kitchen.worktopHeight;
  const changedIds = new Set<string>();
  const parts = model.parts.map((part): ModelPart => {
    if (!part.kitchenHeightRule) return part;
    const bottomMoves = part.kitchenHeightRule !== 'base';
    const topMoves = part.kitchenHeightRule !== 'backsplash';
    const bottom = part.pos[1] - part.size[1] / 2 + (bottomMoves ? delta : 0);
    const top = part.pos[1] + part.size[1] / 2 + (topMoves ? delta : 0);
    if (part.measurementId) changedIds.add(part.measurementId);
    return {
      ...part,
      pos: [part.pos[0], (bottom + top) / 2, part.pos[2]],
      size: [part.size[0], top - bottom, part.size[2]],
    };
  });
  const members = new Map<string, ModelPart[]>();
  for (const part of parts) {
    if (!part.measurementId || !changedIds.has(part.measurementId)) continue;
    const list = members.get(part.measurementId) ?? [];
    list.push(part);
    members.set(part.measurementId, list);
  }
  const measurements = model.measurements && {
    ...model.measurements,
    targets: model.measurements.targets.map((target) => {
      const selected = members.get(target.id);
      if (!selected) return target;
      const bottom = Math.min(...selected.map((part) => part.pos[1] - part.size[1] / 2));
      const top = Math.max(...selected.map((part) => part.pos[1] + part.size[1] / 2));
      return {
        ...target,
        origin: [target.origin[0], (bottom + top) / 2, target.origin[2]] as Vector3Tuple,
        size: [target.size[0], top - bottom, target.size[2]] as Vector3Tuple,
        heightSource: `${target.heightSource}; сравнение со столешницей ${height * 1000} мм`,
      };
    }),
  };
  return {
    ...model,
    parts,
    kitchen: { ...model.kitchen, worktopHeight: height },
    ...(measurements ? { measurements } : {}),
  };
}
