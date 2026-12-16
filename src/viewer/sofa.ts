import type { ApartmentModel, ModelPart } from '../model/types.ts';
import type { MeasurementTarget } from '../model/measurement-types.ts';
import type { ViewerOptions } from './types.ts';
import { effectiveCutHeight } from './cut-height.ts';

import { finishes, sofaParts, type Upholstery } from '../model/sofa.ts';

export function withSofa(model: ApartmentModel): ApartmentModel {
  const target = model.measurements?.targets.find((item) => item.id === 'sofa');
  if (
    !target ||
    target.kind !== 'object' ||
    target.rotation !== 0 ||
    Math.abs(target.size[0] - 3.122) > 1e-6 ||
    Math.abs(target.size[2] - 1.15) > 1e-6 ||
    !model.parts.some((p) => p.group === 'furniture' && p.measurementId === 'sofa')
  )
    return model;
  const sofaX = target.origin[0] - target.size[0] / 2;
  const sofaZ = target.origin[2] - target.size[2] / 2;
  const sofaWidth = target.size[0];
  const sofaDepth = target.size[2];
  const parts = sofaParts(sofaX, sofaZ, sofaWidth, sofaDepth);
  for (const part of parts) part.measurementId = 'sofa';
  const bottom = Math.min(...parts.map((p) => p.pos[1] - p.size[1] / 2));
  const top = Math.max(...parts.map((p) => p.pos[1] + p.size[1] / 2));
  const x = sofaWidth / 2,
    z = sofaDepth / 2;
  const replacement: MeasurementTarget = {
    ...target,
    label: 'Диван',
    origin: [target.origin[0], (bottom + top) / 2, target.origin[2]],
    size: [sofaWidth, top - bottom, sofaDepth],
    footprint: [
      {
        outer: [
          [-x, -z],
          [x, -z],
          [x, z],
          [-x, z],
        ],
      },
    ],
    heightSource: 'приближение по рендерам гостиной 5 и 8',
  };
  return {
    ...model,
    materials: { ...model.materials, ...finishes },
    parts: [...model.parts.filter((p) => p.measurementId !== 'sofa'), ...parts],
    measurements: model.measurements && {
      ...model.measurements,
      targets: model.measurements.targets.map((t) => (t.id === 'sofa' ? replacement : t)),
    },
  };
}

export function detailVisible(model: ApartmentModel, options: ViewerOptions) {
  const target = model.measurements?.targets.find((t) => t.id === 'sofa');
  return (
    !!target &&
    (options.mode === 'full' ||
      options.mode === 'auto' ||
      options.mode === 'low' ||
      effectiveCutHeight(options.mode, options.cutHeight) >=
        target.origin[1] + target.size[1] / 2 - 1e-7)
  );
}
export function upholstered(part: ModelPart): part is Upholstery {
  return part.measurementId === 'sofa' && 'profile' in part;
}
