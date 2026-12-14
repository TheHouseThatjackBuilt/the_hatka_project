import { sofaParts } from '../../model/sofa.ts';
import type { ModelBuilder } from '../core/builder.ts';
import { PLAN } from '../plan.ts';

export const PET_BOWL_XS = [0.495, 0.666] as const;

export function buildLivingRoom(model: ModelBuilder) {
  const { box, ellipsoid, cylinder } = model;
  const l = PLAN.living;
  // Match the envelope and finishes of the upholstered browser meshes in the base exports.
  for (const p of sofaParts(l.sofaX, 0, l.sofaWidth, l.sofaDepth))
    model.add(p.name, p.shape, p.pos, p.size, p.finish, p.group, p.rot);
  const consoleZ = l.sofaDepth + l.sofaToConsole;
  // Width, depth and clearance from the plan. Low cabinetry and the bridge
  // with an oxblood niche are based on views 1, 3 and 11.
  const w = l.consoleWidth;
  box('TV console 1935 x 400', 0, consoleZ, w, l.consoleDepth, 0.024, 'light_oak', 0.388);
  box('TV console niche', 0.398, consoleZ + 0.012, 0.365, 0.382, 0.275, 'wine', 0.114);
  for (const [x, width] of [
    [0, 0.398],
    [0.763, w - 0.763],
  ] as const) {
    box('TV console carcass', x, consoleZ + 0.02, width, 0.38, 0.28, 'light_oak', 0.108);
    const count = x === 0 ? 1 : 3;
    for (let i = 0; i < count; i++)
      box(
        'TV console drawer',
        x + (i * width) / count + 0.002,
        consoleZ,
        width / count - 0.004,
        0.021,
        0.273,
        'light_oak',
        0.11,
      );
  }
  for (const x of PET_BOWL_XS) {
    cylinder('Pet bowl under TV console', x, consoleZ + 0.2, 0.07, 0.045, 'white', 0.02);
    cylinder('Pet bowl recess', x, consoleZ + 0.2, 0.054, 0.005, 'dark', 0.065);
  }
  box(
    'Projector screen',
    0.038,
    consoleZ + l.consoleDepth - 0.012,
    w - 0.076,
    0.006,
    1.04,
    'projection',
    0.87,
  );
  box('Living projector body', 0.901, 0.28, 0.295, 0.221, 0.112, 'dark', 2.37);
  ellipsoid('Living projector lens', 1.092, 0.502, 0.087, 0.033, 0.072, 'black', 2.39);
  cylinder('Living projector mount', 1.049, 0.38, 0.034, 0.218, 'dark', 2.482);
  cylinder('Living projector plate', 1.049, 0.38, 0.082, 0.022, 'dark', 2.678);
  const x = l.sideTable.x,
    z = l.sideTable.z + 0.09;
  // Retain the 500 mm transverse measure; view 5 gives an elongated silhouette.
  model.add(
    'Living side table D500',
    'cylinder',
    [x, 0.418, z],
    [l.sideTable.diameter, 0.052, 0.86],
    'butter',
  );
  for (const [dx, dz] of [
    [-0.09, -0.21],
    [0.09, -0.12],
    [0.004, 0.225],
  ] as const)
    cylinder('Living side table leg', x + dx, z + dz, 0.074, 0.374, 'butter', 0.018);
  box('Coffee decor book', x - 0.115, z + 0.015, 0.245, 0.224, 0.036, 'walnut', 0.444);
  box('Coffee decor checkerboard', x - 0.112, z + 0.018, 0.239, 0.218, 0.003, 'porcelain', 0.48);
  for (let i = 0; i < 4; i++)
    ellipsoid(
      'Coffee decor vase',
      x - 0.043,
      z - 0.202,
      0.1,
      0.1,
      0.049,
      'wine',
      0.444 + i * 0.031,
    );
  cylinder('Coffee decor candle', x + 0.087, z - 0.155, 0.023, 0.056, 'porcelain', 0.444);
  for (let i = 0; i < 3; i++)
    box(
      'Console decor book',
      1.526 + i * 0.006,
      consoleZ + 0.075,
      0.272 - i * 0.01,
      0.22,
      0.031,
      i === 1 ? 'oak_light' : 'porcelain',
      0.412 + i * 0.031,
    );
  box('Console decor frame', 1.353, consoleZ + 0.248, 0.157, 0.028, 0.183, 'walnut', 0.412);
  box('Console decor print', 1.362, consoleZ + 0.246, 0.139, 0.003, 0.165, 'porcelain', 0.421);
  ellipsoid(
    'Console decor print motif',
    1.43,
    consoleZ + 0.24,
    0.084,
    0.013,
    0.118,
    'door_metal',
    0.442,
  );
  box('Console decor calendar', 1.19, consoleZ + 0.163, 0.108, 0.043, 0.144, 'wine', 0.412);
  box('Console decor calendar page', 1.2, consoleZ + 0.16, 0.088, 0.004, 0.087, 'porcelain', 0.445);
  cylinder('Console lamp base', 0.198, consoleZ + 0.2, 0.081, 0.013, 'chrome', 0.412);
  cylinder('Console lamp stem', 0.198, consoleZ + 0.2, 0.008, 0.205, 'chrome', 0.425);
  ellipsoid('Console lamp dome', 0.198, consoleZ + 0.2, 0.231, 0.231, 0.122, 'chrome', 0.605);
  cylinder('Console lamp bulb', 0.198, consoleZ + 0.2, 0.085, 0.008, 'warm_bulb', 0.599);
}
