import type { ModelBuilder } from '../core/builder.ts';

// Fittings and vertical dimensions are visual estimates from renders 28–49.
export function wallToilet(model: ModelBuilder, name: string, x: number, back: number) {
  const { box, ellipsoid, cylinder } = model;
  box(name + ' mount', x - 0.154, back - 0.24, 0.308, 0.24, 0.255, 'white', 0.164);
  ellipsoid(name + ' bowl', x, back - 0.28, 0.35, 0.56, 0.305, 'white', 0.14);
  box(name + ' seat', x - 0.174, back - 0.555, 0.348, 0.55, 0.036, 'white', 0.424);
  box(name + ' lid', x - 0.174, back - 0.555, 0.348, 0.55, 0.022, 'porcelain', 0.464);
  box(name + ' flush', x - 0.107, back - 0.022, 0.214, 0.014, 0.124, 'chrome', 0.892);
  for (const side of [-1, 1])
    box(
      name + ' button',
      x + side * 0.041 - 0.039,
      back - 0.025,
      0.078,
      0.004,
      0.051,
      'kitchen_metal',
      0.926,
    );
  name = name.replace(' WC', ' accessories');
  const sx = x + 0.276;
  box(name + ' holder', x - 0.305, back - 0.103, 0.013, 0.103, 0.016, 'chrome', 0.733);
  box(name + ' paper roll', x - 0.298, back - 0.158, 0.106, 0.104, 0.104, 'white', 0.692);
  box(name + ' paper tail', x - 0.297, back - 0.158, 0.104, 0.002, 0.085, 'white', 0.657);
  cylinder(name + ' bidet spray', sx, back - 0.07, 0.015, 0.134, 'chrome', 0.689);
  box(name + ' spray holder', sx - 0.018, back - 0.084, 0.036, 0.078, 0.023, 'chrome', 0.717);
  box(name + ' hose', sx - 0.09, back - 0.083, 0.098, 0.046, 0.49, 'chrome', 0.208);
  cylinder(name + ' brush', x - 0.274, back - 0.073, 0.041, 0.19, 'chrome', 0.026);
  cylinder(name + ' brush handle', x - 0.274, back - 0.073, 0.007, 0.167, 'chrome', 0.216);
}

export function bottles(
  model: ModelBuilder,
  name: string,
  x: number,
  z: number,
  y: number,
  alongZ = false,
) {
  for (let i = 0; i < 3; i++) {
    const px = x + (alongZ ? 0 : i * 0.067),
      pz = z + (alongZ ? i * 0.067 : 0);
    const h = [0.127, 0.095, 0.15][i]!;
    model.cylinder(name + ' bottle', px, pz, 0.028, h, i === 1 ? 'walnut' : 'porcelain', y);
    model.cylinder(name + ' cap', px, pz, 0.015, 0.024, 'dark', y + h);
    model.cylinder(
      name + ' label',
      px,
      pz,
      0.0285,
      0.043,
      i === 1 ? 'stone' : 'oak_light',
      y + 0.027,
    );
  }
}

export function towelRail(model: ModelBuilder, name: string, x: number, z: number) {
  for (const dx of [-0.048, 0.048]) {
    model.cylinder(name + ' upright', x + dx, z, 0.016, 1.38, 'chrome', 0.53);
    for (const y of [0.626, 1.735])
      model.box(name + ' bracket', x + dx - 0.01, z, 0.02, 0.078, 0.019, 'chrome', y);
  }
  for (const y of [0.62, 1.73])
    model.box(name + ' bar', x - 0.058, z - 0.016, 0.116, 0.032, 0.03, 'chrome', y);
}

export function spotRail(model: ModelBuilder, name: string, x: number, z: number, length: number) {
  model.box(name + ' track', x, z - 0.009, length, 0.018, 0.016, 'dark', 2.674);
  for (const t of [0.12, 0.5, 0.88]) {
    model.cylinder(name + ' light', x + t * length, z, 0.029, 0.096, 'chrome', 2.578);
    model.cylinder(name + ' lens', x + t * length, z, 0.025, 0.004, 'spot', 2.574);
  }
}

/** Open bath with recessed floor, four sides and an overhanging rim. */
export function bathtub(
  model: ModelBuilder,
  name: string,
  x: number,
  z: number,
  w = 1.7,
  d = 0.7,
  h = 0.6,
) {
  const { box, cylinder } = model;
  box(`${name} base`, x, z, w, d, 0.12, 'bath_flute', 0.04);
  box(`${name} back`, x, z, w, 0.075, h - 0.16, 'white', 0.16);
  box(`${name} inner front`, x, z + d - 0.075, w, 0.063, h - 0.16, 'white', 0.16);
  box(`${name} apron`, x, z + d - 0.012, w, 0.012, h - 0.16, 'bath_flute', 0.16);
  for (const [suffix, sideX] of [
    ['left end', x],
    ['right end', x + w - 0.1],
  ] as const) {
    box(`${name} ${suffix}`, sideX, z + 0.075, 0.1, d - 0.15, h - 0.16, 'white', 0.16);
  }
  box(`${name} recessed floor`, x + 0.1, z + 0.075, w - 0.2, d - 0.15, 0.025, 'white', 0.16);
  for (const [suffix, rimZ] of [
    ['back rim', z],
    ['front rim', z + d - 0.105],
  ] as const) {
    box(`${name} ${suffix}`, x, rimZ, w, 0.105, 0.025, 'white', h - 0.01);
  }
  for (const [suffix, rimX] of [
    ['left rim', x],
    ['right rim', x + w - 0.15],
  ] as const) {
    box(`${name} ${suffix}`, rimX, z + 0.105, 0.15, d - 0.21, 0.025, 'white', h - 0.01);
  }
  cylinder(`${name} drain`, x + w - 0.28, z + d / 2, 0.026, 0.006, 'dark', 0.186);
  box(`${name} overflow`, x + w - 0.108, z + d / 2 - 0.055, 0.012, 0.11, 0.035, 'dark', h - 0.14);
}
