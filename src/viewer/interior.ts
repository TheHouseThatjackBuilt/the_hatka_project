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
const living = [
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
// Interior views are composed inside the existing walls. IDs match the supplied render numbers.
const bath = [
  {
    id: 'bath-38',
    title: 'Тумба и зеркало',
    eye: [1.807, 1.29, 4.644],
    aim: [0.025, 1.293, 4.685],
    span: 0.69,
  },
  {
    id: 'bath-39',
    title: 'Вход',
    eye: [0.105, 1.247, 4.514],
    aim: [1.84, 1.235, 4.514],
    span: 0.69,
  },
  {
    id: 'bath-40',
    title: 'Шкаф над инсталляцией',
    eye: [0.91, 1.392, 3.34],
    aim: [0.91, 1.34, 5.49],
    span: 0.49,
  },
  {
    id: 'bath-41',
    title: 'Ванна',
    eye: [0.984, 1.362, 5.382],
    aim: [0.984, 1.298, 3.282],
    span: 0.51,
  },
  {
    id: 'bath-42',
    title: 'Подвесной унитаз',
    eye: [0.689, 1.164, 4.202],
    aim: [1.412, 0.77, 5.389],
    span: 0.49,
  },
  {
    id: 'bath-43',
    title: 'Раковина',
    eye: [1.182, 1.28, 4.233],
    aim: [0.183, 1.009, 4.843],
    span: 0.55,
  },
  {
    id: 'bath-44',
    title: 'Свет у зеркала',
    eye: [1.641, 1.439, 4.13],
    aim: [0.06, 1.38, 4.899],
    span: 0.492,
  },
  {
    id: 'bath-45',
    title: 'Смеситель ванны',
    eye: [0.714, 1.188, 4.148],
    aim: [1.066, 0.901, 3.36],
    span: 0.56,
  },
  {
    id: 'bath-46',
    title: 'Полки над ванной',
    eye: [1.243, 1.162, 4.47],
    aim: [0.173, 1.041, 3.615],
    span: 0.5,
  },
  {
    id: 'bath-47',
    title: 'Вид от шторы',
    eye: [1.752, 1.29, 3.762],
    aim: [0.123, 1.136, 3.71],
    span: 0.456,
  },
  {
    id: 'bath-48',
    title: 'Борт ванны',
    eye: [0.207, 1.318, 3.546],
    aim: [1.751, 1.09, 3.912],
    span: 0.47,
  },
  {
    id: 'bath-49',
    title: 'Вид от ванны',
    eye: [0.91, 1.248, 3.328],
    aim: [0.91, 1.208, 5.466],
    span: 0.625,
  },
] as const satisfies readonly Shot[];
const shower = [
  {
    id: 'shower-29',
    title: 'Стеклянная перегородка',
    eye: [5.049, 1.314, 5.783],
    aim: [6.613, 1.316, 5.808],
    span: 0.63,
  },
  {
    id: 'shower-28',
    title: 'Шкаф и зелень',
    eye: [5.434, 1.31, 5.087],
    aim: [5.427, 1.451, 6.35],
    span: 0.534,
  },
  {
    id: 'shower-30',
    title: 'Из душевой',
    eye: [6.555, 1.39, 5.772],
    aim: [5.024, 1.256, 5.772],
    span: 0.611,
  },
  {
    id: 'shower-31',
    title: 'Дубовая дверь',
    eye: [5.41, 1.315, 6.282],
    aim: [5.41, 1.163, 5.043],
    span: 0.583,
  },
  {
    id: 'shower-32',
    title: 'Верхний душ',
    eye: [6.25, 1.434, 5.085],
    aim: [6.25, 1.533, 6.522],
    span: 0.428,
  },
  {
    id: 'shower-33',
    title: 'Стеклоблоки',
    eye: [5.308, 1.324, 5.802],
    aim: [6.615, 1.307, 5.802],
    span: 0.559,
  },
  {
    id: 'shower-34',
    title: 'Полотенцесушитель',
    eye: [6.539, 1.269, 5.67],
    aim: [5.044, 1.209, 5.67],
    span: 0.529,
  },
  {
    id: 'shower-35',
    title: 'Вход в душевую',
    eye: [6.061, 1.21, 6.443],
    aim: [6.045, 1.174, 5.065],
    span: 0.56,
  },
  {
    id: 'shower-36',
    title: 'Декор над шкафом',
    eye: [5.208, 1.983, 5.587],
    aim: [5.499, 2.341, 6.375],
    span: 0.518,
  },
  {
    id: 'shower-37',
    title: 'Ниши и лейка',
    eye: [5.957, 1.508, 5.384],
    aim: [6.328, 1.41, 6.423],
    span: 0.51,
  },
] as const satisfies readonly Shot[];
export const INTERIORS = [
  { label: 'Кухня-гостиная', value: 'front', shots: living },
  { label: 'Ванная', value: 'bath-38', shots: bath },
  { label: 'Душевая', value: 'shower-29', shots: shower },
] as const;
export const SHOTS = [...living, ...bath, ...shower];
export function interiorRoom(view: InteriorView) {
  return INTERIORS.find((room) => room.shots.some((shot) => shot.id === view))!;
}
export function stepView(view: InteriorView, delta: number) {
  const { shots } = interiorRoom(view);
  const index = shots.findIndex((shot) => shot.id === view);
  return shots[(index + delta + shots.length) % shots.length]!.id;
}
export type InteriorView = (typeof SHOTS)[number]['id'];
export const LIGHTING_OPTIONS = [
  { value: 'day', label: 'День' },
  { value: 'evening', label: 'Вечер' },
  { value: 'cinema', label: 'Кино' },
] as const;
// Minimum vertical span in landscape, expressed as tan(fov / 2).
const minimumSpan: Partial<Record<InteriorView, number>> = {
  kitchen: 1.04,
  dining: 0.84,
  screen: 0.67,
  front: 0.606,
  tile: 0.443,
  console: 0.443,
  'shower-36': 0.46,
  'shower-37': 0.72,
  'shower-28': 1.27,
  'shower-32': 1.04,
  'shower-29': 1.12,
  'shower-30': 1.12,
  'bath-38': 0.964,
  'bath-39': 0.964,
  'bath-43': 0.46,
  'bath-45': 0.46,
};
export function frameInterior(lens: PerspectiveCamera, view: InteriorView, aspect: number) {
  const shot: Shot = SHOTS.find((s) => s.id === view)!;
  lens.aspect = aspect;
  const minimum =
    minimumSpan[view] ??
    (view.startsWith('shower-') ? 1.01 : view.startsWith('bath-') ? 0.823 : 0.584);
  lens.fov = (360 / Math.PI) * Math.atan(Math.max(minimum, shot.span / Math.max(aspect, 0.46)));
  lens.position.set(...shot.eye);
  lens.lookAt(...shot.aim);
  lens.updateProjectionMatrix();
  lens.updateMatrixWorld();
}
