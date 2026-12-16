import type { ModelBuilder } from '../core/builder.ts';
import { bathtub, bottles, wallToilet, spotRail, towelRail } from '../furniture/bathroom.ts';
import { PLAN } from '../plan.ts';

// Footprints from sheet 09. Joinery, heights, accessories and finishes from views 38–49.
export function buildMainBathroom(model: ModelBuilder) {
  const { box, cylinder, ellipsoid } = model;
  const p = PLAN.mainBathroom;
  const end = p.north + p.bathDepth;
  const start = end + p.vanityGap;
  const back = start + p.vanityLength;
  const centre = start + p.vanityLength / 2;
  const edge = p.vanityDepth;
  const w = p.width;
  bathtub(model, 'Bathroom 1 bathtub 1835 x 800', p.west, p.north, w, p.bathDepth);
  // Thin linings stay inside the room, including the return above the doorway.
  for (const [mat, base, height] of [
    ['bath_stone', 0.025, 1.145],
    ['bath_flute', 1.17, 1.53],
  ] as const) {
    box('Bath north lining', 0, p.north, w, 0.009, height, mat, base);
    box('Bath west lining', 0, p.north + 0.009, 0.008, back - p.north - 0.009, height, mat, base);
    box(
      'Bath east return',
      w - 0.008,
      p.north + 0.009,
      0.008,
      p.doorStart - p.north - 0.009,
      height,
      mat,
      base,
    );
    box(
      'Bath east pier',
      w - 0.008,
      p.doorStart + p.doorWidth,
      0.008,
      back - p.doorStart - p.doorWidth,
      height,
      mat,
      base,
    );
  }
  box('Bath east header', w - 0.008, p.doorStart, 0.008, p.doorWidth, 0.26, 'bath_flute', 2.44);
  // Wall taps and hand shower on the long edge, with a suspended hose.
  for (const x of [0.89, 1.06, 1.18, 1.31])
    ellipsoid('Bath taps rosette', x, p.north + 0.03, 0.057, 0.053, 0.057, 'chrome', 0.849);
  box('Bath taps spout', 0.874, p.north + 0.038, 0.032, 0.215, 0.028, 'chrome', 0.865);
  cylinder('Bath taps outlet', 0.89, p.north + 0.235, 0.016, 0.042, 'chrome', 0.823);
  cylinder('Bath taps wand', 1.31, p.north + 0.074, 0.018, 0.217, 'chrome', 0.845);
  box('Bath taps hose', 1.165, p.north + 0.044, 0.157, 0.128, 0.463, 'chrome', 0.417);
  for (const h of [0.887, 1.16]) {
    box('Bath ledge shelf', 0.009, p.north + 0.018, 0.133, 0.634, 0.021, 'bath_stone', h);
    bottles(model, 'Bath ledge', 0.079, p.north + 0.14, h + 0.021, true);
  }
  box('Bathroom 1 bath curtain rod', 0, end - 0.045, w, 0.024, 0.022, 'chrome', 2.63);
  for (let i = 0; i < 11; i++) {
    const x = w - 0.423 + i * 0.036;
    cylinder('Bath curtain hanger', x, end - 0.045, 0.007, 0.065, 'chrome', 2.569);
    box(
      'Bath curtain fold',
      x - 0.033,
      end - 0.087 + (i % 2) * 0.026,
      0.067,
      0.084,
      1.98,
      'bath_linen',
      0.595,
    );
  }
  // One counter-mounted vessel. Keep the cabinetry and pulls inside the audited footprint.
  box(
    'Bathroom 1 west vanity carcass',
    0,
    start,
    edge - 0.04,
    p.vanityLength,
    0.761,
    'bath_timber',
    0.04,
  );
  for (let i = 0; i < 3; i++) {
    const d = p.vanityLength / 3,
      z = start + (i + 0.5) * d;
    box(
      'Bathroom 1 west vanity front',
      edge - 0.04,
      z - d / 2 + 0.002,
      0.021,
      d - 0.004,
      0.757,
      'bath_timber',
      0.043,
    );
    ellipsoid(
      'Bathroom 1 west vanity cutout',
      edge - 0.018,
      z,
      0.004,
      0.199,
      0.199,
      'door_metal',
      0.105,
    );
    ellipsoid('Bathroom 1 west vanity knob', edge - 0.0095, z, 0.019, 0.022, 0.022, 'brass', 0.738);
  }
  box('Bathroom 1 stone top', 0, start, edge, p.vanityLength, 0.045, 'stone', 0.801);
  box('Bath basin base', 0.065, centre - 0.368, 0.394, 0.736, 0.032, 'white', 0.846);
  for (const x of [0.065, 0.441])
    box('Bath basin lip', x, centre - 0.368, 0.018, 0.736, 0.105, 'white', 0.875);
  for (const z of [centre - 0.368, centre + 0.35])
    box('Bath basin end', 0.083, z, 0.358, 0.018, 0.105, 'white', 0.875);
  cylinder('Bath basin drain', 0.234, centre, 0.026, 0.005, 'chrome', 0.878);
  box('Bath basin spout', 0.008, centre - 0.013, 0.23, 0.026, 0.024, 'chrome', 1.072);
  cylinder('Bath basin outlet', 0.222, centre, 0.013, 0.038, 'chrome', 1.037);
  ellipsoid('Bath basin control', 0.03, centre + 0.114, 0.054, 0.066, 0.066, 'chrome', 1.053);
  bottles(model, 'Bath cosmetics', 0.12, start + 0.055, 0.846, true);
  box('Bath mirror frame', 0.01, centre - 0.564, 0.047, 1.128, 0.824, 'dark', 1.202);
  box('Bath mirror glass', 0.055, centre - 0.549, 0.007, 1.098, 0.794, 'bath_mirror', 1.217);
  for (const z of [centre - 0.278, centre + 0.278]) {
    box('Bath sconces mount', 0.008, z - 0.015, 0.086, 0.03, 0.03, 'brass', 2.163);
    ellipsoid('Bath sconces opal', 0.111, z, 0.145, 0.145, 0.145, 'sconce', 2.106);
  }
  box('Bathroom 1 installation shelf', 0, back, w, p.installationDepth, 1.143, 'bath_stone', 0.026);
  wallToilet(model, 'Bathroom 1 WC', w - 0.4, back);
  towelRail(model, 'Bath towel', 0.874, back - 0.078);
  box('Bath storage back', 0, back + 0.168, w, 0.032, 1.53, 'walnut', 1.17);
  for (let i = 0; i < 3; i++)
    box('Bath storage panel', 0.438 + 0.465 * i, back, 0.461, 0.17, 1.528, 'bath_timber', 1.17);
  for (const y of [1.171, 1.54, 1.91, 2.28, 2.665])
    box('Bath storage shelf', 0.008, back, 0.43, 0.17, 0.026, 'walnut', y);
  for (const y of [1.197, 1.566]) bottles(model, 'Bath storage', 0.124, back + 0.087, y);
  for (let i = 0; i < 3; i++)
    box('Bath storage linen', 0.081, back + 0.01, 0.263, 0.149, 0.054, 'linen', 1.936 + i * 0.055);
  for (const z of [3.77, 4.74]) spotRail(model, 'Bath ceiling', 0.183, z, 1.47);
}
