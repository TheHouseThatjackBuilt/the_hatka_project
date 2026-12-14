import type { ModelBuilder } from '../core/builder.ts';
import { PLAN } from '../plan.ts';
import { DEFAULT_KITCHEN_COUNTER_HEIGHT } from '../../model/kitchen-types.ts';
import type { KitchenHeightRule } from '../../model/kitchen-types.ts';

/** Plan footprints are preserved. Heights are user choices; joinery details approximate the renders. */
export function buildKitchen(model: ModelBuilder) {
  const { box, cylinder, ellipsoid } = model;
  const k = PLAN.kitchen;
  const height = DEFAULT_KITCHEN_COUNTER_HEIGHT;
  const counterThickness = 0.035;
  const baseTop = height - counterThickness;
  const upperBottom = 1.55;
  const tallTop = 2.6;
  const frontZ = k.back - k.depth;
  const returnX = k.east - k.returnWidth;
  const cornerZ = k.back - k.returnDepth;
  const middleZ = cornerZ - k.middleDepth;
  const fridgeZ = middleZ - k.fridgeDepth;
  function mark(first: number, rule: KitchenHeightRule, tileSize?: [number, number]) {
    for (const part of model.parts.slice(first)) {
      part.kitchenHeightRule = rule;
      if (tileSize) part.tileSize = tileSize;
    }
  }
  const rule = (value: KitchenHeightRule) => {
    model.parts.at(-1)!.kitchenHeightRule = value;
  };

  function base(name: string, x: number, z: number, w: number, d: number, front: 'north' | 'west') {
    const north = front === 'north';
    box(
      name,
      x + (north ? 0 : 0.04),
      z + (north ? 0.04 : 0),
      w - (north ? 0 : 0.04),
      d - (north ? 0.04 : 0),
      baseTop - 0.1 - (name === 'Kitchen base 2' ? 0.18 : 0),
      'kitchen_wood',
      0.1,
    );
    rule('base');
    if (name === 'Kitchen base 4') {
      box(name + ' / drawer', x + 0.003, z + 0.022, w - 0.006, 0.018, 0.148, 'kitchen_wood', 0.104);
      box(name + ' / pull', x + 0.12, z, w - 0.24, 0.022, 0.012, 'kitchen_metal', 0.22);
      box(name + ' / plinth', x, z + 0.075, w, d - 0.075, 0.1, 'kitchen_wood');
      for (const [stileX, stileWidth] of [
        [x + 0.003, 5.227 - (x + 0.003)],
        [5.831, x + w - 0.003 - 5.831],
      ] as const)
        box(name + ' / stile', stileX, z + 0.022, stileWidth, 0.018, 0.594, 'kitchen_wood', 0.256);
      box(
        name + ' / top trim',
        x + 0.003,
        z + 0.022,
        w - 0.006,
        0.018,
        baseTop - 0.857,
        'kitchen_wood',
        0.855,
      );
      rule('base');
      return;
    }
    box(
      `${name} / door`,
      x + (north ? 0.003 : 0.022),
      z + (north ? 0.022 : 0.003),
      north ? w - 0.006 : 0.018,
      north ? 0.018 : d - 0.006,
      baseTop - 0.108,
      'kitchen_wood',
      0.105,
    );
    rule('base');
    box(
      `${name} / plinth`,
      x + (north ? 0 : 0.075),
      z + (north ? 0.075 : 0),
      w - (north ? 0 : 0.075),
      d - (north ? 0.075 : 0),
      0.1,
      'kitchen_wood',
    );
    ellipsoid(
      `${name} / knob`,
      x + (north ? w - 0.06 : 0.012),
      z + (north ? 0.012 : d - 0.06),
      north ? 0.018 : 0.024,
      north ? 0.024 : 0.018,
      0.018,
      'kitchen_metal',
      baseTop - 0.045,
    );
    rule('lift');
  }
  let x = k.west;
  for (const [index, width] of k.modules.entries()) {
    base(
      `Kitchen base ${index + 1}${index === 0 ? ' dishwasher' : ''}`,
      x,
      frontZ,
      width,
      k.depth,
      'north',
    );
    x += width;
  }
  base('Kitchen corner return', returnX, cornerZ, k.returnWidth, k.returnDepth, 'west');
  let first = model.parts.length;
  // Four pieces leave an actual opening above the sink while the full
  // counter still spans the original 2474 x 750 mm.
  const sinkX = k.west + k.modules[0];
  const innerX = sinkX + 0.016,
    innerZ = 2.472,
    innerWidth = 0.568,
    innerDepth = 0.468;
  for (const [label, x0, z0, width, depth] of [
    ['west', k.west, frontZ, innerX - k.west, k.depth],
    ['east', innerX + innerWidth, frontZ, returnX - innerX - innerWidth, k.depth],
    ['front', innerX, frontZ, innerWidth, innerZ - frontZ],
    ['rear', innerX, innerZ + innerDepth, innerWidth, k.back - innerZ - innerDepth],
  ] as const)
    box(
      'Kitchen worktop ' + label,
      x0,
      z0,
      width,
      depth,
      counterThickness,
      'kitchen_stone',
      baseTop,
    );
  box(
    'Kitchen return worktop',
    returnX,
    cornerZ,
    k.returnWidth,
    k.returnDepth,
    counterThickness,
    'kitchen_stone',
    baseTop,
  );
  mark(first, 'lift');

  first = model.parts.length;
  for (const z of [2.456, 2.94])
    box('Kitchen sink outline rail', sinkX, z, 0.6, 0.016, 0.006, 'kitchen_metal', height);
  for (const sideX of [sinkX, sinkX + 0.584])
    box('Kitchen sink outline stile', sideX, 2.472, 0.016, 0.468, 0.006, 'kitchen_metal', height);
  const basinBottom = height - 0.172;
  box(
    'Kitchen sink bowl',
    innerX,
    innerZ,
    innerWidth,
    innerDepth,
    0.006,
    'kitchen_metal',
    basinBottom,
  );
  for (const x0 of [innerX, innerX + innerWidth - 0.008])
    box(
      'Kitchen sink bowl wall',
      x0,
      innerZ,
      0.008,
      innerDepth,
      0.175,
      'kitchen_metal',
      basinBottom,
    );
  for (const z0 of [innerZ, innerZ + innerDepth - 0.008])
    box(
      'Kitchen sink bowl edge',
      innerX,
      z0,
      innerWidth,
      0.008,
      0.175,
      'kitchen_metal',
      basinBottom,
    );
  cylinder('Kitchen mixer', sinkX + 0.3, 3.035, 0.015, 0.25, 'kitchen_metal', height);
  box(
    'Kitchen mixer spout',
    sinkX + 0.286,
    2.88,
    0.028,
    0.16,
    0.022,
    'kitchen_metal',
    height + 0.23,
  );
  cylinder('Kitchen mixer pedestal', sinkX + 0.3, 3.035, 0.025, 0.02, 'chrome', height);
  cylinder('Kitchen mixer aerator', sinkX + 0.3, 2.894, 0.014, 0.028, 'chrome', height + 0.207);
  cylinder('Kitchen mixer control', sinkX + 0.43, 3.032, 0.021, 0.063, 'chrome', height);
  box('Kitchen mixer lever', sinkX + 0.426, 3.019, 0.008, 0.072, 0.009, 'chrome', height + 0.063);
  cylinder(
    'Kitchen sink drain',
    sinkX + 0.3,
    2.73,
    0.049,
    0.004,
    'kitchen_metal',
    basinBottom + 0.006,
  );
  cylinder(
    'Kitchen sink drain centre',
    sinkX + 0.3,
    2.73,
    0.027,
    0.005,
    'dark',
    basinBottom + 0.006,
  );
  box('Induction hob', 5.239, 2.487, 0.58, 0.49, 0.008, 'black', height);
  for (const [cx, cz, radius] of [
    [5.38, 2.625, 0.085],
    [5.67, 2.625, 0.065],
    [5.38, 2.835, 0.065],
    [5.67, 2.835, 0.085],
  ] as const)
    cylinder('Hob cooking zone', cx, cz, radius, 0.002, 'dark', height + 0.008);
  mark(first, 'lift');

  // Integrated refrigerator and appliance column face west; footprints include fronts and pulls.
  for (const [name, z, depth] of [
    ['Refrigerator 720 x 700', fridgeZ, k.fridgeDepth],
    ['Kitchen appliance tower', middleZ, k.middleDepth],
  ] as const) {
    box(
      `${name} carcass`,
      returnX + 0.04,
      z,
      k.returnWidth - 0.04,
      depth,
      tallTop - 0.1,
      'kitchen_wood',
      0.1,
    );
    box(`${name} / plinth`, returnX + 0.075, z, k.returnWidth - 0.075, depth, 0.1, 'kitchen_wood');
    const sections = name.startsWith('Refrigerator')
      ? [
          [0.105, 0.805],
          [0.935, 1.645],
        ]
      : [
          [0.105, 0.805],
          [0.92, 1.668],
        ];
    for (const [index, [y, h]] of sections.entries())
      box(
        `${name} / door ${index + 1}`,
        returnX + 0.022,
        z + 0.003,
        0.018,
        depth - 0.006,
        h!,
        'kitchen_wood',
        y!,
      );
  }
  for (const [y, h] of [
    [0.35, 0.24],
    [1.06, 0.34],
  ])
    box(
      'Refrigerator 720 x 700 / pull',
      returnX,
      fridgeZ + k.fridgeDepth - 0.055,
      0.022,
      0.016,
      h!,
      'kitchen_metal',
      y!,
    );
  // View 10 locates the oven directly below the hob. No assumption about a hidden microwave.
  const centre = 5.529;
  box('Kitchen oven 600', centre - 0.3, frontZ + 0.016, 0.6, 0.024, 0.594, 'black', 0.256);
  box(
    'Kitchen oven glass',
    centre - 0.267,
    frontZ + 0.012,
    0.534,
    0.004,
    0.364,
    'door_metal',
    0.309,
  );
  for (const y of [0.387, 0.492])
    box('Kitchen oven rack', centre - 0.231, frontZ + 0.011, 0.462, 0.002, 0.005, 'dark', y);
  box('Kitchen oven grip', centre - 0.24, frontZ - 0.014, 0.48, 0.03, 0.021, 'door_metal', 0.704);
  box('Kitchen oven display', centre - 0.056, frontZ + 0.011, 0.112, 0.006, 0.029, 'dark', 0.78);
  for (const dx of [-0.018, -0.006, 0.006, 0.018])
    box(
      'Kitchen oven digits',
      centre + dx,
      frontZ + 0.009,
      0.005,
      0.002,
      0.011,
      'porcelain',
      0.789,
    );
  for (const dx of [-0.201, 0.201])
    ellipsoid(
      'Kitchen oven control',
      centre + dx,
      frontZ + 0.009,
      0.041,
      0.018,
      0.041,
      'chrome',
      0.774,
    );
  box(
    'Kitchen appliance tower pull',
    returnX,
    middleZ + 0.023,
    0.022,
    0.014,
    0.28,
    'kitchen_metal',
    0.978,
  );
  first = model.parts.length;
  const decorBase = height;
  ellipsoid('Counter decor bowl', 4.974, 2.845, 0.294, 0.259, 0.069, 'olive', decorBase);
  for (const [dx, dz, dy] of [
    [-0.08, 0.018, 0],
    [0.003, 0.064, 0.002],
    [0.08, 0.007, 0],
    [0.008, -0.038, 0.017],
    [-0.04, 0.015, 0.069],
    [0.04, 0.013, 0.072],
  ] as const)
    ellipsoid(
      'Counter decor lemon',
      4.974 + dx,
      2.845 + dz,
      0.088,
      0.072,
      0.072,
      'lemon',
      decorBase + 0.038 + dy,
      dx * 7,
    );
  for (const [i, x] of [4.753, 4.639].entries()) {
    const z = 2.969;
    cylinder('Counter decor cup', x, z, 0.052, 0.09, i ? 'olive' : 'wine', decorBase);
    cylinder('Counter decor rim', x, z, 0.056, 0.006, 'porcelain', decorBase + 0.09);
    cylinder('Counter decor cup interior', x, z, 0.05, 0.002, 'walnut', decorBase + 0.096);
  }
  box('Counter decor tray', 4.655, 2.542, 0.21, 0.176, 0.013, 'walnut', decorBase);
  for (const x of [4.71, 4.807])
    ellipsoid(
      'Counter decor lemon',
      x,
      2.626,
      0.091,
      0.068,
      0.07,
      'lemon',
      decorBase + 0.013,
      0.43,
    );
  mark(first, 'lift');

  x = k.west;
  for (const [index, width] of [...k.modules, k.returnWidth].entries()) {
    const name = `Kitchen wall cabinet ${index + 1}`;
    box(name, x, k.back - 0.38, width, 0.38, tallTop - upperBottom, 'kitchen_upper', upperBottom);
    box(
      `${name} / door`,
      x + 0.003,
      k.back - 0.398,
      width - 0.006,
      0.018,
      tallTop - upperBottom - 0.006,
      'kitchen_upper',
      upperBottom + 0.003,
    );
    x += width;
  }
  first = model.parts.length;
  box(
    'Kitchen backsplash main',
    k.west,
    k.back - 0.012,
    k.east - k.west,
    0.012,
    upperBottom - height,
    'green_tile',
    height,
  );
  box(
    'Kitchen backsplash return',
    k.east - 0.012,
    cornerZ,
    0.012,
    k.returnDepth,
    upperBottom - height,
    'green_tile',
    height,
  );
  mark(first, 'backsplash', [0.1, 0.2]);
  box(
    'Kitchen undercabinet light',
    k.west,
    k.back - 0.38,
    k.east - k.west,
    0.014,
    0.008,
    'kitchen_light',
    upperBottom - 0.014,
  );
}
