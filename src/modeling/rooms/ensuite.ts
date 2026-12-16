import type { ModelBuilder } from '../core/builder.ts';
import { bottles, wallToilet, spotRail } from '../furniture/bathroom.ts';
import { PLAN } from '../plan.ts';

// The plan labels the wet zone 820 × 1499 mm. Fittings and finishes follow views 28–37.
export function buildEnsuite(model: ModelBuilder) {
  const { box, cylinder, ellipsoid } = model;
  const p = PLAN.ensuite;
  const x = p.west + p.toiletWidth,
    z = p.north,
    w = p.bathWidth,
    d = p.bathLength;
  const back = p.south - p.installationDepth;
  const east = x + w;
  box('Ensuite shower tray', x, z, w, d, 0.098, 'bath_ivory', 0.026);
  box('Ensuite shower drain', x + 0.114, z + d - 0.1, w - 0.228, 0.026, 0.004, 'chrome', 0.124);
  box('Ensuite shower threshold', x, z, 0.054, d, 0.043, 'bath_ivory', 0.124);
  box('Ensuite dry floor', p.west, z, p.toiletWidth, back - z, 0.005, 'bath_ivory', 0.026);
  box('Ensuite west lining', p.west, z, 0.008, back - z, 2.667, 'bath_ivory', 0.032);
  box('Ensuite north lining', x, z, w, 0.009, 2.576, 'bath_square', 0.124);
  box('Ensuite north lintel', p.west, z, p.toiletWidth, 0.009, 0.6, 'bath_ivory', 2.1);
  box(
    'Ensuite east lining',
    east - 0.008,
    z + 0.009,
    0.008,
    d - 0.009,
    2.576,
    'bath_square',
    0.124,
  );
  box('Ensuite south lining', x, p.south - 0.012, w - 0.008, 0.012, 2.576, 'bath_square', 0.124);
  // Cast-glass strip is a facing only. It does not cut the partition into the bedroom.
  for (let row = 0; row < 13; row++)
    for (let col = 0; col < 2; col++)
      box(
        'Ensuite blocks glass',
        east - 0.043,
        z + 0.012 + col * 0.198,
        0.035,
        0.193,
        0.193,
        'bath_block',
        0.127 + row * 0.198,
      );
  // Sliding leaf and fixed panel on separate guides along the dry side.
  for (const [i, start] of [0, d / 2 - 0.012].entries()) {
    const sx = x + 0.009 + 0.024 * i;
    box(
      'Ensuite screen glass',
      sx,
      z + start + 0.012,
      0.01,
      d / 2 - 0.006,
      2.186,
      'showerglass',
      0.175,
    );
    for (const offset of [0.007, d / 2 - 0.004])
      box(
        'Ensuite screen upright',
        sx - 0.005,
        z + start + offset,
        0.02,
        0.016,
        2.208,
        'white',
        0.16,
      );
  }
  for (const base of [0.161, 2.35])
    box('Ensuite screen track', x, z, 0.054, d, 0.027, 'white', base);
  box('Ensuite screen handle', x - 0.028, z + 0.177, 0.016, 0.021, 0.38, 'white', 0.888);
  for (const base of [0.888, 1.25])
    box('Ensuite screen bracket', x - 0.028, z + 0.177, 0.043, 0.021, 0.018, 'white', base);
  // Recesses formed with a shallow tiled return instead of modifying the shell.
  for (const [y, h] of [
    [0.124, 0.647],
    [1.119, 0.46],
    [1.933, 0.767],
  ] as const)
    box('Ensuite niches pier', east - 0.232, p.south - 0.126, 0.222, 0.112, h, 'bath_ivory', y);
  for (const y of [0.771, 1.579])
    bottles(model, 'Ensuite niches', east - 0.191, p.south - 0.066, y);
  const cx = x + 0.33;
  cylinder('Ensuite fittings rain head', cx, p.south - 0.354, 0.152, 0.024, 'chrome', 2.116);
  box('Ensuite fittings arm', cx - 0.012, p.south - 0.354, 0.024, 0.347, 0.024, 'chrome', 2.169);
  cylinder('Ensuite fittings joint', cx, p.south - 0.354, 0.012, 0.045, 'chrome', 2.136);
  cylinder('Ensuite fittings wand', cx - 0.118, p.south - 0.071, 0.016, 0.224, 'chrome', 0.919);
  box('Ensuite fittings hose', cx - 0.13, p.south - 0.139, 0.198, 0.085, 0.526, 'chrome', 0.4);
  box('Ensuite fittings outlet', cx + 0.058, p.south - 0.162, 0.023, 0.152, 0.027, 'chrome', 0.902);
  ellipsoid('Ensuite controls plate', east - 0.033, z + 0.742, 0.055, 0.082, 0.12, 'chrome', 0.992);
  box('Ensuite controls lever', east - 0.091, z + 0.737, 0.051, 0.013, 0.072, 'chrome', 1.011);
  box(
    'Ensuite installation shelf',
    p.west,
    back,
    p.toiletWidth,
    p.installationDepth,
    1.142,
    'bath_ivory',
    0.032,
  );
  wallToilet(model, 'Ensuite WC', 5.399, back);
  for (let i = 0; i < 2; i++)
    box(
      'Ensuite cupboard door',
      p.west + 0.009 + i * 0.389,
      back,
      0.385,
      0.198,
      1.19,
      'bath_timber',
      1.174,
    );
  box(
    'Ensuite cupboard picture frame',
    p.west + 0.114,
    back + 0.096,
    0.259,
    0.034,
    0.29,
    'olive',
    2.364,
  );
  box(
    'Ensuite cupboard picture',
    p.west + 0.137,
    back + 0.093,
    0.213,
    0.004,
    0.244,
    'door_metal',
    2.387,
  );
  cylinder('Ensuite cupboard pot', x - 0.13, back + 0.096, 0.083, 0.117, 'walnut', 2.364);
  ellipsoid('Ensuite cupboard foliage', x - 0.145, back, 0.243, 0.25, 0.24, 'leaf', 2.345);
  ellipsoid(
    'Ensuite cupboard trailing foliage',
    x - 0.15,
    back - 0.084,
    0.125,
    0.126,
    0.316,
    'leaf_dark',
    2.129,
  );
  for (const dz of [0, 0.106]) {
    cylinder('Ensuite towel post', p.west + 0.071, z + 0.33 + dz, 0.016, 1.327, 'chrome', 0.576);
    for (const y of [0.692, 1.738])
      box('Ensuite towel bracket', p.west + 0.009, z + 0.316 + dz, 0.07, 0.028, 0.021, 'chrome', y);
  }
  for (const y of [0.682, 1.743])
    box('Ensuite towel rail', p.west + 0.054, z + 0.312, 0.032, 0.142, 0.033, 'chrome', y);
  spotRail(model, 'Ensuite ceiling', p.west + 0.134, z + 0.595, 1.306);
}
