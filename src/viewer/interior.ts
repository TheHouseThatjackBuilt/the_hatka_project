import type { PerspectiveCamera } from 'three';
import type { Vector3Tuple } from '../model/types.ts';

export type Lighting = 'day' | 'evening' | 'cinema';
interface Shot {
  id: string;
  title: string;
  eye: Vector3Tuple;
  aim: Vector3Tuple;
  span: number;
}
// Compositions correspond to the twelve render filenames, independent of screen shape.
// span is tan(horizontal field of view / 2) before the landscape limit.
export const SHOTS = [
  {
    id: 'front',
    title: 'Диван у окна',
    eye: [1.574, 1.14, 3.02],
    aim: [1.574, 0.85, 0.48],
    span: 0.9,
  },
  {
    id: 'side',
    title: 'Журнальный столик',
    eye: [1.956, 1.042, 2.478],
    aim: [0.51, 0.652, 1.123],
    span: 0.6,
  },
  { id: 'garden', title: 'Фитостена', eye: [3.58, 1.3, 1.67], aim: [0.08, 1.22, 1.62], span: 0.68 },
  {
    id: 'sofa-angle',
    title: 'Гостиная',
    eye: [2.955, 1.42, 2.39],
    aim: [1.28, 1.14, 0.44],
    span: 0.87,
  },
  {
    id: 'through',
    title: 'Из гостиной',
    eye: [0.36, 1.25, 2.53],
    aim: [2.74, 1.14, 0.71],
    span: 0.77,
  },
  {
    id: 'screen',
    title: 'Проектор',
    eye: [1.555, 1.13, 0.599],
    aim: [1.53, 1.165, 3.164],
    span: 0.81,
  },
  {
    id: 'console',
    title: 'Тумба и лампа',
    eye: [1.52, 0.946, 1.533],
    aim: [0.851, 0.765, 2.977],
    span: 0.57,
  },
  {
    id: 'passage',
    title: 'Через проём',
    eye: [4.96, 1.38, 0.99],
    aim: [1.78, 1.12, 2.53],
    span: 0.59,
  },
  {
    id: 'wide',
    title: 'Из кухни',
    eye: [5.788, 1.4, 1.646],
    aim: [2.32, 1.24, 1.569],
    span: 0.952,
  },
  {
    id: 'kitchen',
    title: 'Фасады кухни',
    eye: [4.748, 1.372, 0.746],
    aim: [4.748, 1.368, 3.05],
    span: 0.883,
  },
  {
    id: 'tile',
    title: 'Фартук и мойка',
    eye: [4.142, 1.43, 1.733],
    aim: [4.95, 1.14, 2.925],
    span: 0.593,
  },
  {
    id: 'dining',
    title: 'Обеденная зона',
    eye: [4.723, 1.3, 2.409],
    aim: [4.723, 1.12, 0.069],
    span: 0.848,
  },
] as const satisfies readonly Shot[];
export type InteriorView = (typeof SHOTS)[number]['id'];
export const LIGHTING_OPTIONS = [
  { value: 'day', label: 'День' },
  { value: 'evening', label: 'Вечер' },
  { value: 'cinema', label: 'Кино' },
] as const;
export function frameInterior(lens: PerspectiveCamera, view: InteriorView, aspect: number) {
  const shot: Shot = SHOTS.find((s) => s.id === view)!;
  lens.aspect = aspect;
  const minimum =
    view === 'kitchen'
      ? 1.04
      : view === 'dining'
        ? 0.84
        : view === 'screen'
          ? 0.67
          : view === 'front'
            ? 0.606
            : view === 'tile' || view === 'console'
              ? 0.443
              : 0.584;
  lens.fov = (360 / Math.PI) * Math.atan(Math.max(minimum, shot.span / Math.max(aspect, 0.46)));
  lens.position.set(...shot.eye);
  lens.lookAt(...shot.aim);
  lens.updateProjectionMatrix();
  lens.updateMatrixWorld();
}
