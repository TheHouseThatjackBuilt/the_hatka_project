import type { ApartmentModel, ModelPart } from '../model/types.ts';
import type { MeasurementTarget } from '../model/measurement-types.ts';
import { withKitchenHeight } from '../model/kitchen-height.ts';
import { isClipped, effectiveCutHeight } from './cut-height.ts';
import type { ViewerOptions } from './types.ts';

// Explicit membership avoids guessing room boundaries from an object's centre.
// Only named furniture assemblies participate; walls and openings still occlude picks.
export const ROOMS = [
  {
    id: 'living',
    label: 'Кухня-гостиная',
    items: [
      'sofa',
      'living-table',
      'tv-console',
      'dining-table',
      'dining-chair-west',
      'dining-chair-east',
      'dining-chair-south',
      'kitchen-backsplash-main',
      'kitchen-backsplash-return',
      'kitchen-worktop',
      'kitchen-return-top',
      'kitchen-base-1',
      'kitchen-base-2',
      'kitchen-base-3',
      'kitchen-base-4',
      'kitchen-corner',
      'kitchen-return',
      'fridge',
      'kitchen-upper-1',
      'kitchen-upper-2',
      'kitchen-upper-3',
      'kitchen-upper-4',
      'kitchen-upper-5',
      'oven',
      'kitchen-sink',
      'kitchen-mixer',
      'hob',
      'kitchen-light',
      'counter-decor',
      'dining-shelf',
      'dining-vase',
      'dining-pendants',
      'dining-green',
      'projector',
      'console-lamp',
      'console-decor',
      'coffee-decor',
      'living-garden',
      'window-garden',
      'ac',
      'sconce',
      'lounge-track',
      'cook-track',
      'lounge-reveal',
      'dining-reveal',
      'lounge-shade',
      'dining-shade',
      'pet-bowl-1',
      'pet-bowl-2',
    ],
  },
  {
    id: 'study',
    label: 'Кабинет',
    items: [
      'study-desk',
      'study-chair-west',
      'study-chair-south',
      'study-window-cabinet',
      'study-upper',
      'study-plants',
    ],
  },
  {
    id: 'bedroom',
    label: 'Спальня',
    items: [
      'bed',
      'bedside-west',
      'bedside-east',
      'bedside-light-1',
      'bedside-light-2',
      'bedroom-storage',
      'bedroom-desk',
      'bedroom-chair',
      'bedroom-curtains',
      'plant-rack',
    ],
  },
  {
    id: 'hall',
    label: 'Холл и прихожая',
    items: [
      'hall-wardrobe',
      'hall-shallow',
      'hall-console',
      'entrance-bench',
      'utility-base',
      'laundry-cabinet',
      'washing-machine',
      'dryer',
      'utility-storage',
    ],
  },
  {
    id: 'cloak',
    label: 'Гардеробная',
    items: ['cloak-north', 'cloak-west', 'cloak-south', 'cloak-clothes', 'robot-dock'],
  },
  {
    id: 'bath',
    label: 'Большой санузел',
    items: [
      'main-bath',
      'main-vanity',
      'main-basin',
      'main-cosmetics',
      'main-accessories',
      'main-mirror',
      'main-sconces',
      'main-storage',
      'main-towel',
      'main-taps',
      'main-ledge',
      'main-curtain',
      'main-light',
      'main-north',
      'main-west',
      'main-east',
      'main-toilet',
      'main-installation',
      'bath-curtain-rod',
    ],
  },
  {
    id: 'ensuite',
    label: 'Малый санузел',
    items: [
      'ensuite-shower',
      'ensuite-accessories',
      'ensuite-screen',
      'ensuite-blocks',
      'ensuite-fittings',
      'ensuite-controls',
      'ensuite-niches',
      'ensuite-cupboard',
      'ensuite-towel',
      'ensuite-light',
      'ensuite-west',
      'ensuite-east',
      'ensuite-south',
      'ensuite-north',
      'ensuite-floor',
      'ensuite-toilet',
      'ensuite-installation',
    ],
  },
] as const;
export type RoomId = (typeof ROOMS)[number]['id'];
const owner = new Map<string, RoomId>(
  ROOMS.flatMap((room) => room.items.map((id) => [id, room.id] as const)),
);
export function roomOf(id: string) {
  return owner.get(id);
}

const palettes = {
  fabric: {
    label: 'Обивка',
    colors: [
      ['Песок', '#c8ae8e'],
      ['Олива', '#79805a'],
      ['Терракота', '#b16c53'],
      ['Индиго', '#485877'],
    ],
  },
  wood: {
    label: 'Дерево',
    colors: [
      ['Ясень', '#e0cba6'],
      ['Дуб', '#ba8b58'],
      ['Орех', '#805335'],
      ['Венге', '#48332b'],
    ],
  },
  fronts: {
    label: 'Фасады',
    colors: [
      ['Слоновая кость', '#eee7d9'],
      ['Шалфей', '#91a08b'],
      ['Глина', '#b5755b'],
      ['Графит', '#484944'],
    ],
  },
  tile: {
    label: 'Фартук',
    colors: [
      ['Молочный', '#e5dccc'],
      ['Терракота', '#b46950'],
      ['Бирюза', '#3e7776'],
      ['Графит', '#484b50'],
    ],
  },
} as const;
export interface FinishSlot {
  kind: keyof typeof palettes;
  materials: readonly string[];
  family?: string;
}
export interface EditorObject {
  id: string;
  room: RoomId;
  label: string;
  target: MeasurementTarget;
  parts: ModelPart[];
  colors: Record<string, string>;
  slot?: FinishSlot;
}
export interface EditorState {
  active: boolean;
  selected: string | null;
  hidden: readonly string[];
  colors: Readonly<Record<string, string>>;
  focus?: { id: string };
}
export const initialEditor: EditorState = { active: false, selected: null, hidden: [], colors: {} };
const woodKeys = ['bath_timber', 'light_oak', 'oak', 'oak_light', 'walnut', 'trim_oak'];
export function slotFor(id: string): FinishSlot | undefined {
  if (id === 'sofa') return { kind: 'fabric', materials: ['studyGraphite'] };
  if (id.startsWith('kitchen-backsplash-'))
    return { kind: 'tile', materials: ['green_tile'], family: 'Обе стены' };
  if (id.startsWith('kitchen-upper-'))
    return { kind: 'fronts', materials: ['kitchen_upper'], family: 'Весь верхний ряд' };
  if (id.startsWith('kitchen-base-') || id === 'kitchen-corner')
    return { kind: 'fronts', materials: ['kitchen_wood'], family: 'Весь нижний ряд' };
  if (id === 'kitchen-return' || id === 'fridge')
    return { kind: 'wood', materials: ['kitchen_wood'], family: 'Обе колонны' };
  if (id.startsWith('dining-chair-'))
    return { kind: 'wood', materials: ['light_oak'], family: 'Все три стула' };
  if (
    [
      'tv-console',
      'dining-table',
      'dining-shelf',
      'bed',
      'bedroom-desk',
      'bedroom-chair',
      'bedside-west',
      'bedside-east',
      'study-desk',
      'study-upper',
      'study-window-cabinet',
      'hall-console',
      'hall-wardrobe',
      'entrance-bench',
      'cloak-north',
      'cloak-west',
      'cloak-south',
      'main-vanity',
      'main-storage',
      'ensuite-cupboard',
      'lounge-reveal',
      'dining-reveal',
    ].includes(id)
  )
    return { kind: 'wood', materials: woodKeys };
  return undefined;
}
export function catalog(source: ApartmentModel, height?: number) {
  const model = withKitchenHeight(source, height);
  const partsById = new Map<string, ModelPart[]>();
  for (const part of model.parts) {
    const id = part.measurementId;
    if (!id || part.group !== 'furniture' || !owner.has(id)) continue;
    const parts = partsById.get(id) ?? [];
    parts.push(part);
    partsById.set(id, parts);
  }
  const targets = new Map(model.measurements?.targets.map((t) => [t.id, t]));
  const result: EditorObject[] = [];
  for (const [id, room] of owner) {
    const target = targets.get(id),
      parts = partsById.get(id);
    if (!target || !parts) continue;
    const colors: Record<string, string> = {};
    for (const p of parts) colors[p.mat] = model.materials[p.mat]![1];
    result.push({ id, room, label: target.label, target, parts, colors, slot: slotFor(id) });
  }
  return result;
}
export function palette(item: EditorObject) {
  const slot = item.slot;
  if (!slot) return;
  const key = slot.materials.find((k) => item.colors[k]);
  if (!key) return;
  const { label, colors } = palettes[slot.kind];
  return { label, choices: [['Исходный', item.colors[key]!] as const, ...colors] };
}

export function paint(state: EditorState, ids: readonly string[], color?: string) {
  const colors = { ...state.colors };
  for (const id of ids) {
    if (!slotFor(id)) continue;
    if (color) colors[id] = color;
    else delete colors[id];
  }
  return { ...state, colors };
}
export function partColor(part: ModelPart, editor?: EditorState) {
  const id = part.measurementId;
  if (!editor || !id || !editor.colors[id]) return;
  return slotFor(id)?.materials.includes(part.mat) ? editor.colors[id] : undefined;
}
export function hiddenPart(part: ModelPart, editor?: EditorState) {
  const id = part.measurementId;
  if (!editor || !id) return false;
  return (
    editor.hidden.includes(id) || (id === 'projector-screen' && editor.hidden.includes('projector'))
  );
}
export function obstruction(item: EditorObject, options: ViewerOptions) {
  if (options.editor?.hidden.includes(item.id)) return 'Скрыт';
  if (!options.furnitureVisible) return 'Мебель выключена';
  if (options.mode === 'auto' || options.mode === 'full') return null;
  if (options.mode === 'low' && item.parts.some((part) => !isClipped(part, options.mode)))
    return null;
  const cut = effectiveCutHeight(options.mode, options.cutHeight);
  if (item.parts.every((p) => p.pos[1] - p.size[1] / 2 >= cut - 1e-7)) return 'Выше среза';
  return null;
}
export function focusObject(options: ViewerOptions, item: EditorObject): ViewerOptions {
  const state = options.editor ?? initialEditor;
  const top = item.target.origin[1] + item.target.size[1] / 2;
  const raise =
    options.mode === 'cut' && top > effectiveCutHeight(options.mode, options.cutHeight) + 1e-7;
  return {
    ...options,
    mode:
      options.mode === 'top'
        ? 'auto'
        : options.mode === 'low' && item.parts.every((part) => isClipped(part, 'low'))
          ? 'full'
          : options.mode,
    cutHeight: raise ? Math.min(2.7, Math.ceil(top * 20) / 20) : options.cutHeight,
    furnitureVisible: true,
    editor: {
      ...state,
      hidden: state.hidden.filter((id) => id !== item.id),
      focus: { id: item.id },
    },
  };
}
