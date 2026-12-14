import type { ModelBuilder } from '../core/builder.ts';
import { CEILING_HEIGHT } from '../core/builder.ts';
import { PLAN } from '../plan.ts';

// Opening bounds and ceiling come from the approved shell. Fixtures, shades,
// foliage and plant envelopes are visual approximations from views 4–12.
export function buildLivingDetails(model: ModelBuilder) {
  const { box, cylinder, ellipsoid } = model;
  for (const [i, [start, end]] of PLAN.northWindows.slice(0, 2).entries()) {
    const name = i === 0 ? 'Lounge reveal' : 'Dining reveal';
    const blind = i === 0 ? 'Lounge shade' : 'Dining shade';
    const width = end - start;
    for (const x of [start, end - 0.024])
      box(name + ' jamb', x, -0.078, 0.024, 0.094, 1.5, 'trim_oak', 0.85);
    box(name + ' lintel', start, -0.078, width, 0.094, 0.024, 'trim_oak', 2.326);
    box(name + ' sill', start, -0.078, width, 0.104, 0.018, 'trim_oak', 0.85);
    const lower = i === 0 ? 1.57 : 1.55;
    const panel = (2.326 - lower - 0.14) / 4;
    for (let n = 0; n < 4; n++) {
      box(
        blind + ' linen',
        start + 0.028,
        -0.043,
        width - 0.056,
        0.012,
        panel - 0.002,
        'blind',
        lower + 0.14 + n * panel,
      );
      box(
        blind + ' batten',
        start + 0.028,
        -0.041,
        width - 0.056,
        0.013,
        0.006,
        'blind_fold',
        lower + 0.14 + n * panel,
      );
    }
    for (let n = 0; n < 6; n++) {
      box(
        blind + ' pleat',
        start + 0.027,
        -0.056,
        width - 0.054,
        0.055,
        0.022,
        'blind_fold',
        lower + n * 0.0235,
      );
    }
    box(blind + ' cord', end - 0.012, -0.015, 0.003, 0.003, 1.06, 'porcelain', 1.22);
    cylinder(blind + ' cord end', end - 0.011, -0.014, 0.006, 0.035, 'brass', 1.19);
  }
  for (const [i, x] of [0.975, 1.22, 3.825].entries()) {
    const base = i === 2 ? 'Dining plants ' : 'Window garden ';
    const tall = i === 0;
    const y = 0.868;
    const h = tall ? 0.158 : 0.136;
    cylinder(base + 'vessel ' + i, x, 0.002, 0.078, h, i === 0 ? 'brass' : 'porcelain', y);
    for (let r = 0; r < 4; r++)
      cylinder(
        base + 'band',
        x,
        0.002,
        0.081,
        tall ? 0.012 : 0.003,
        tall ? 'brass' : 'dark',
        y + 0.018 + r * 0.03,
      );
    cylinder(base + 'soil', x, 0.002, 0.07, 0.008, 'walnut', y + h);
    ellipsoid(
      base + 'foliage ' + i,
      x,
      0.065,
      0.285,
      0.28,
      tall ? 0.27 : 0.22,
      i === 0 ? 'leaf_dark' : 'leaf',
      y + h,
    );
  }
  // Vertical steel trellis on the west wall above the low coffee table.
  const z0 = 1.285;
  for (let i = 0; i < 7; i++)
    box(
      'Living garden grid upright',
      0.023,
      z0 + i * 0.118,
      0.008,
      0.007,
      1.39,
      'door_metal',
      0.575,
    );
  for (let i = 0; i <= 12; i++)
    box('Living garden grid rail', 0.024, z0, 0.009, 0.714, 0.008, 'door_metal', 0.575 + i * 0.115);
  for (let row = 0; row < 3; row++) {
    const y = 0.68 + row * 0.43;
    box('Living garden trough', 0.037, z0 + 0.005, 0.136, 0.704, 0.097, 'dark', y);
    box('Living garden lip', 0.036, z0, 0.144, 0.712, 0.012, 'door_metal', y + 0.092);
    for (let col = 0; col < 3; col++) {
      const k = row * 3 + col;
      const height = [0.53, 0.61, 0.43, 0.69, 0.45, 0.62, 0.65, 0.58, 0.51][k]!;
      ellipsoid(
        'Living garden foliage ' + k,
        0.202,
        z0 + 0.11 + 0.24 * col,
        0.39,
        0.428,
        height,
        k % 3 === 0 || k === 4 ? 'leaf' : 'leaf_dark',
        y + 0.11 - height * 0.58,
      );
    }
  }
  box('Lounge AC housing', 0.006, 0.095, 0.196, 0.865, 0.271, 'white', 2.229);
  box('Lounge AC front', 0.194, 0.098, 0.032, 0.859, 0.193, 'white', 2.3);
  box('Lounge AC outlet', 0.2, 0.114, 0.009, 0.817, 0.032, 'dark', 2.253);
  box('Lounge AC vane', 0.21, 0.113, 0.021, 0.82, 0.012, 'porcelain', 2.258);
  box('Lounge AC display', 0.227, 0.168, 0.002, 0.04, 0.008, 'kitchen_metal', 2.325);
  for (const [z, y] of [
    [0.352, 1.76],
    [0.65, 1.594],
  ] as const) {
    const x = PLAN.living.pierX;
    ellipsoid('Lounge sconce mount', x - 0.023, z, 0.046, 0.115, 0.115, 'brass', y - 0.0575);
    ellipsoid('Lounge sconce reflector', x - 0.057, z, 0.04, 0.277, 0.277, 'olive', y - 0.1385);
    ellipsoid('Lounge sconce globe', x - 0.113, z, 0.102, 0.102, 0.102, 'sconce', y - 0.051);
  }
  // Surface wiring follows the fixtures in the render. Not an electrical plan.
  const top = CEILING_HEIGHT;
  for (const z of [0.594, 1.993]) {
    box(
      'Lounge track cable',
      0.84,
      z - 0.006,
      z === 0.594 ? 1.68 : 2.95,
      0.012,
      0.012,
      'door_metal',
      top - 0.012,
    );
    for (const x of [0.84, 2.52, 3.79]) {
      if (z === 0.594 && x === 3.79) continue;
      box('Lounge track plate', x - 0.107, z - 0.05, 0.214, 0.1, 0.019, 'white', top - 0.019);
      for (const dx of [-0.049, 0.049]) {
        cylinder('Lounge track body', x + dx, z, 0.041, 0.134, 'white', top - 0.153);
        cylinder('Lounge track diffuser', x + dx, z, 0.036, 0.004, 'spot', top - 0.157);
      }
    }
  }
  box('Lounge track cross cable', 1.67, 0.02, 0.012, 3.128, 0.01, 'door_metal', top - 0.01);
  box('Kitchen track cable', 4.885, 0.03, 0.012, 2.012, 0.01, 'door_metal', top - 0.01);
  box('Kitchen track rail', 3.58, 2.032, 2.154, 0.035, 0.038, 'white', top - 0.038);
  for (let j = 0; j < 4; j++) {
    const x = 3.665 + j * 0.66;
    cylinder('Kitchen track swivel', x, 2.05, 0.021, 0.05, 'white', top - 0.083);
    cylinder('Kitchen track body', x, 2.05, 0.039, 0.127, 'white', top - 0.21);
    cylinder('Kitchen track diffuser', x, 2.05, 0.033, 0.004, 'spot', top - 0.214);
  }
}
