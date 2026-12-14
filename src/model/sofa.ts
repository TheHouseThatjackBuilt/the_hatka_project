import type { ApartmentModel, ModelPart } from './types.ts';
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
export function sofaParts(sofaX: number, sofaZ: number, sofaWidth: number, sofaDepth: number) {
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
  return parts;
}
