import type { ApartmentModel, ModelPart } from '../model/types.ts';
import type { MeasurementTarget } from '../model/measurement-types.ts';
import type { ViewerOptions } from './types.ts';
import { effectiveCutHeight } from './cut-height.ts';

// Viewer-only finishes shared with the simplified cut surfaces.
export const finishes = {
  studyGraphite: ['Графит', '#595354', 1],
  studyPillow: ['Угольный', '#373332', 1],
  studyOlive: ['Олива', '#99984f', 1],
  studyStripe: ['Полоска', '#bf9673', 1],
} satisfies ApartmentModel['materials'];
type Profile = 'seat' | 'back' | 'arm' | 'pillow' | 'bolster';
export interface Upholstery extends ModelPart {
  profile: Profile;
  finish: keyof typeof finishes;
}

// The measured object fixes the footprint. Heights and divisions are approximate
// interpretations of kitchen/living references 5, 6 and 8, approved 2026-12-13.
const seatTop = 0.39;
const backTop = 0.75;
const arm = 0.32;
const back = 0.27;
const bottom = 0.026;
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
      name: 'Sofa ' + profile + ' ' + parts.length,
      measurementId: 'sofa',
      profile,
      finish,
      shape: 'box',
      group: 'furniture',
      pos: [sofaX + x + w / 2, (base + top) / 2, sofaZ + z + d / 2],
      size: [w, top - base, d],
      mat: finish,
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
      effectiveCutHeight(options.mode, options.cutHeight) >=
        target.origin[1] + target.size[1] / 2 - 1e-7)
  );
}
export function upholstered(part: ModelPart): part is Upholstery {
  return part.measurementId === 'sofa' && 'profile' in part;
}
