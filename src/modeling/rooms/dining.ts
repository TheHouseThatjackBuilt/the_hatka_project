import { type ModelBuilder } from '../core/builder.ts';
import { PLAN } from '../plan.ts';

/** Freestanding dining furniture and visible objects around the window. */
export function buildDining(model: ModelBuilder) {
  const { add, box, cylinder, ellipsoid } = model;
  const dining = PLAN.kitchen.dining;
  cylinder(
    'Dining tabletop D900',
    dining.x,
    dining.z,
    dining.diameter / 2,
    0.045,
    'porcelain',
    0.735,
  );
  cylinder('Dining central leg', dining.x, dining.z, 0.072, 0.715, 'oak', 0.02);
  cylinder('Dining base', dining.x, dining.z, 0.3, 0.025, 'oak', 0.02);

  function chair(name: string, x: number, z: number, rotation: number) {
    ellipsoid(name + ' seat', x, z, 0.45, 0.44, 0.11, 'light_oak', 0.41, rotation);
    const backX = x - Math.sin(rotation) * 0.19;
    const backZ = z - Math.cos(rotation) * 0.19;
    add(
      name + ' back',
      'box',
      [backX, 0.747, backZ],
      [0.44, 0.226, 0.065],
      'light_oak',
      'furniture',
      rotation,
    );
    for (const dx of [-0.143, 0.143]) {
      const px = backX + dx * Math.cos(rotation),
        pz = backZ - dx * Math.sin(rotation);
      cylinder(name + ' stile', px, pz, 0.017, 0.302, 'light_oak', 0.415);
    }
    for (const dx of [-0.15, 0.15])
      for (const dz of [-0.15, 0.15]) {
        const legX = x + dx * Math.cos(rotation) + dz * Math.sin(rotation);
        const legZ = z - dx * Math.sin(rotation) + dz * Math.cos(rotation);
        cylinder(name + ' leg', legX, legZ, 0.019, 0.455, 'light_oak', 0.018);
      }
  }
  chair('Dining chair west', 3.935, 0.506, Math.PI / 2);
  chair('Dining chair east', 5.012, 0.479, -Math.PI / 2);
  chair('Dining chair south', 4.443, 1.038, Math.PI);

  // The decoration, pendants and cup shelf are approximate from views 9 and 12.
  cylinder('Dining vase body', dining.x, dining.z, 0.062, 0.246, 'porcelain', 0.78);
  cylinder('Dining vase rim', dining.x, dining.z, 0.065, 0.01, 'porcelain', 1.026);
  model.add('Dining vase spray', 'sphere', [dining.x, 1.29, dining.z], [0.58, 0.57, 0.434], 'wine');
  for (const [index, x] of [dining.x - 0.08, dining.x + 0.085].entries()) {
    const name = 'Dining pendant ' + (index + 1) + ' ';
    const base = index ? 1.65 : 1.79;
    cylinder(name + 'plate', x, 0.57, 0.06, 0.02, 'door_metal', 2.68);
    cylinder(name + 'cord', x, 0.57, 0.0045, 2.68 - base - 0.183, 'door_metal', base + 0.183);
    for (const [j, mat] of (['wine', 'warm_bulb', 'wine'] as const).entries()) {
      cylinder(name + mat, x, 0.57, 0.071, 0.061, mat, base + 0.061 * j);
      ellipsoid(name + 'rim', x, 0.57, 0.155, 0.155, 0.069, mat, base + 0.061 * j);
    }
  }
  const x = 5.485,
    w = 0.573,
    z = 0.025;
  box('Dining shelf back', x, z, w, 0.012, 1.407, 'walnut', 0.842);
  for (const dx of [0, w - 0.017])
    box('Dining shelf side', x + dx, z, 0.017, 0.155, 1.407, 'walnut', 0.842);
  const cupColors = ['porcelain', 'olive', 'wine', 'sage', 'kitchen_upper', 'dark'] as const;
  for (let i = 0; i <= 7; i++) {
    const y = 0.842 + i * 0.198;
    box('Dining shelf board', x, z, w, 0.151, 0.02, 'walnut', y);
    if (i === 7) break;
    for (let j = 0; j < 3; j++) {
      if ((j + 2 * i) % 5 === 0) continue;
      const cx = x + 0.099 + 0.177 * j;
      const mat = cupColors[(j + i * 4) % cupColors.length]!;
      const h = 0.077 + 0.018 * ((i + j) % 3);
      cylinder('Dining shelf cup', cx, 0.104, 0.045, h, mat, y + 0.02);
      cylinder('Dining shelf cup inside', cx, 0.104, 0.037, 0.002, 'walnut', y + 0.02 + h);
      ellipsoid('Dining shelf cup handle', cx + 0.044, 0.103, 0.057, 0.018, 0.052, mat, y + 0.035);
    }
  }
}
