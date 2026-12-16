import { finishes } from '../../model/sofa.ts';
import type { ModelMaterial } from '../../model/types.ts';
import { GREEN_TILE_COLOR } from '../../model/finish-presets.ts';

const MATERIALS = {
  wall: ['Warm plaster', '#eeeae2', 1],
  slab: ['Concrete slab', '#aaa59b', 1],
  oak: ['Natural oak', '#bba081', 1],
  oak_light: ['Oak front', '#cfb99a', 1],
  floor: ['Oak flooring', '#d5bea0', 1],
  joint: ['Floor joints', '#bca58b', 1],
  tile: ['Warm grey tile', '#c5c5bc', 1],
  tilejoint: ['Tile grout', '#aeafa7', 1],
  white: ['Porcelain and painted joinery', '#f5f2ea', 1],
  stone: ['Pale stone worktop', '#e0dfd5', 1],
  dark: ['Graphite metal', '#41464a', 1],
  black: ['Appliance glass', '#252c30', 1],
  linen: ['Ivory upholstery', '#e4ded0', 1],
  sage: ['Sage upholstery', '#9da993', 1],
  terra: ['Clay textile', '#b47e66', 1],
  glass: ['Window glass', '#a9c4ca', 0.24],
  showerglass: ['Shower glass', '#b8d1d1', 0.18],
  mirror: ['Mirror', '#b8c7c6', 0.75],
  green: ['Leaves', '#658463', 1],
  rug: ['Woven rug', '#d6ccba', 1],
  door_metal: ['Black door metal', '#202121', 1],
  door_glass: ['Patterned door glass · visual approximation', '#d8d4c8', 0.38],
  kitchen_wood: ['Kitchen oak · render approximation', '#c4a47c', 1],
  kitchen_upper: ['Warm ivory kitchen fronts', '#eee9dc', 1],
  kitchen_stone: ['Light kitchen worktop', '#dfd8c4', 1],
  kitchen_metal: ['Kitchen metal hardware', '#a8aba5', 1],
  // Render studies 28–49. Base colours survive export, joints and grain are viewer details.
  bath_flute: ['Vertical olive ceramic', GREEN_TILE_COLOR, 1],
  bath_square: ['Olive shower mosaic', GREEN_TILE_COLOR, 1],
  bath_ivory: ['Ivory glazed squares', '#eee6da', 1],
  bath_stone: ['Sand limestone', '#e4d7c4', 1],
  bath_timber: ['Oiled oak', '#a97957', 1],
  bath_block: ['Green cast glass', '#80956a', 1],
  bath_mirror: ['Silvered glass', '#b9b8a9', 1],
  bath_linen: ['Oatmeal curtain', '#d7c7b1', 1],
  green_tile: ['Shared olive glazed tile · render approximation', GREEN_TILE_COLOR, 1],
  kitchen_light: ['Warm under-cabinet strip', '#ffdc9a', 1],
  // Visual finishes from the twelve kitchen/living views, not product swatches.
  ...finishes,
  wine: ['Oxblood lacquer', '#70242b', 1],
  porcelain: ['Warm porcelain', '#ede4d4', 1],
  olive: ['Olive lacquer', '#737443', 1],
  walnut: ['Smoked oak', '#674533', 1],
  brass: ['Satin brass', '#b08a55', 1],
  chrome: ['Polished steel', '#b9b9b6', 1],
  warm_bulb: ['Opal diffuser', '#fff1cb', 1],
  light_oak: ['Honey oak', '#c19c73', 1],
  leaf: ['Fresh leaves', '#688042', 1],
  leaf_dark: ['Deep leaves', '#29472d', 1],
  lemon: ['Lemon', '#f2c532', 1],
  projection: ['Projection on plaster', '#eeeae2', 1],
  butter: ['Primrose lacquer', '#c9b86c', 1],
  blind: ['Olive roman blind', '#74794c', 1],
  blind_fold: ['Roman blind pleat', '#4b522b', 1],
  trim_oak: ['Oak window reveal', '#a07954', 1],
  spot: ['Track light diffuser', '#fff3d4', 1],
  sconce: ['Wall light diffuser', '#fff2c4', 1],
} satisfies Record<string, ModelMaterial>;

export type MaterialId = keyof typeof MATERIALS;

export function createMaterials(): Record<string, ModelMaterial> {
  return Object.fromEntries(
    Object.entries(MATERIALS).map(([id, value]) => [id, [...value] as ModelMaterial]),
  );
}
