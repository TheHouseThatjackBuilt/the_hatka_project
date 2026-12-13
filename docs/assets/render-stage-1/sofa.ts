import type { ApartmentModel, ModelPart } from '../../../src/model/types.ts';
import { PLAN } from '../../../src/modeling/plan.ts';
import { makeMeasurementTarget } from '../../../src/modeling/core/measurement-target.ts';
import { effectiveCutHeight } from '../../../src/viewer/cut-height.ts';
import type { ViewerOptions } from '../../../src/viewer/types.ts';

export type Variant = 'original' | 'clay' | 'fabric';
// Local finish variants for the diagnostic viewer, including the cut surfaces.
export const finishes = {
  studyGraphite: ['Графит', '#595354', 1],
  studyPillow: ['Угольный', '#373332', 1],
  studyOlive: ['Олива', '#99984f', 1],
  studyStripe: ['Полоска', '#bf9673', 1],
} satisfies ApartmentModel['materials'];
export function studySource(model: ApartmentModel): ApartmentModel {
  // Keep indices for the room stable when the two sofa representations have different lengths.
  const fixed = model.parts.filter((p) => p.measurementId !== 'sofa');
  return {
    ...model,
    materials: { ...model.materials, ...finishes },
    parts: [...fixed, ...model.parts.filter((p) => p.measurementId === 'sofa')],
  };
}
type Profile = 'seat' | 'back' | 'arm' | 'pillow' | 'bolster';
export interface Upholstery extends ModelPart {
  profile: Profile;
  finish: keyof typeof finishes;
}

// Study only. PLAN fixes the footprint. Heights and divisions are approximate
// interpretations of kitchen/living references 5, 6 and 8, approved 2026-12-13.
const { sofaX, sofaWidth, sofaDepth } = PLAN.living;
const seatTop = 0.39;
const backTop = 0.75;
const arm = 0.32;
const back = 0.27;
const bottom = 0.026;
export function withSofa(model: ApartmentModel, variant: Variant): ApartmentModel {
  if (variant === 'original') return model;
  const parts: Upholstery[] = [];
  function part(
    profile: Profile,
    x: number,
    z: number,
    w: number,
    d: number,
    base: number,
    top: number,
    finish: keyof typeof finishes = 'studyGraphite',
    rot = 0,
  ) {
    parts.push({
      name: 'Study sofa ' + profile + ' ' + parts.length,
      profile,
      finish,
      shape: 'box',
      group: 'furniture',
      pos: [sofaX + x + w / 2, (base + top) / 2, z + d / 2],
      size: [w, top - base, d],
      mat: variant === 'clay' ? 'linen' : finish,
      rot,
    });
  }
  // The left arm reaches the front. The right end is an open seat.
  part('arm', 0, 0, arm, sofaDepth, bottom, backTop);
  const edge = [arm, 1.37, 2.44, sofaWidth];
  for (let i = 1; i < edge.length; i++) {
    const x = edge[i - 1]!,
      width = edge[i]! - x;
    part('seat', x, back, width, sofaDepth - back, bottom, seatTop);
    part('back', x, 0, width, back, bottom, backTop);
  }
  for (const [i, x] of [0.58, 1.09, 1.6, 2.11].entries()) {
    const stripe = i % 2 === 1;
    part(
      'pillow',
      x,
      0.25,
      0.49,
      0.215,
      seatTop - 0.044,
      stripe ? 0.742 : 0.718,
      stripe ? 'studyStripe' : 'studyPillow',
      i % 2 === 0 ? -0.045 : 0.03,
    );
  }
  part('pillow', 2.676, 0.355, 0.39, 0.218, seatTop - 0.042, 0.801, 'studyOlive', -0.64);
  part('bolster', arm + 0.014, 0.31, 0.134, 0.51, seatTop - 0.032, seatTop + 0.102, 'studyOlive');
  const target = makeMeasurementTarget(parts, {
    id: 'sofa',
    label: 'Диван · проба',
    kind: 'object',
    planSource: 'лист 09, 3122 × 1150 мм',
    heightSource: 'приближение по рендерам гостиной 5 и 8',
  });
  return {
    ...model,
    parts: [...model.parts.filter((p) => p.measurementId !== 'sofa'), ...parts],
    measurements: model.measurements && {
      ...model.measurements,
      targets: model.measurements.targets.map((t) => (t.id === 'sofa' ? target : t)),
    },
  };
}

export function detailVisible(model: ApartmentModel, options: ViewerOptions) {
  const target = model.measurements?.targets.find((t) => t.id === 'sofa');
  return (
    !!target &&
    (options.mode === 'full' ||
      effectiveCutHeight(options.mode, options.cutHeight) >=
        target.origin[1] + target.size[1] / 2 - 1e-7)
  );
}
export function upholstered(part: ModelPart): part is Upholstery {
  return part.measurementId === 'sofa' && 'profile' in part;
}
