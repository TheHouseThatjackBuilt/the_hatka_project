import type { ModelBuilder } from '../core/builder.ts';
import { chair } from '../furniture/seating.ts';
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

  cylinder(
    'Dining tabletop D900',
    k.dining.x,
    k.dining.z,
    k.dining.diameter / 2,
    0.045,
    'oak_light',
    0.735,
  );
  cylinder('Dining central leg', k.dining.x, k.dining.z, 0.072, 0.715, 'oak', 0.02);
  cylinder('Dining base', k.dining.x, k.dining.z, 0.3, 0.025, 'oak', 0.02);
  chair(model, 'Dining chair west', 3.935, 0.506, Math.PI / 2);
  chair(model, 'Dining chair east', 5.012, 0.479, -Math.PI / 2);
  chair(model, 'Dining chair south', 4.443, 1.038, Math.PI);

  function base(name: string, x: number, z: number, w: number, d: number, front: 'north' | 'west') {
    const north = front === 'north';
    box(
      name,
      x + (north ? 0 : 0.04),
      z + (north ? 0.04 : 0),
      w - (north ? 0 : 0.04),
      d - (north ? 0.04 : 0),
      baseTop - 0.1,
      'kitchen_wood',
      0.1,
    );
    rule('base');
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
  box(
    'Kitchen worktop 2474 x 750',
    k.west,
    frontZ,
    returnX - k.west,
    k.depth,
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
  const sinkX = k.west + k.modules[0];
  for (const z of [2.456, 2.94])
    box('Kitchen sink outline rail', sinkX, z, 0.6, 0.016, 0.006, 'kitchen_metal', height);
  for (const sideX of [sinkX, sinkX + 0.584])
    box('Kitchen sink outline stile', sideX, 2.472, 0.016, 0.468, 0.006, 'kitchen_metal', height);
  box('Kitchen sink bowl', sinkX + 0.016, 2.472, 0.568, 0.468, 0.004, 'black', height);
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
          [0.105, 0.48],
          [1.635, 0.95],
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
  for (const [name, y, h] of [
    ['oven', 0.6, 0.6],
    ['microwave', 1.22, 0.4],
  ] as const) {
    box(
      `Kitchen appliance tower / ${name}`,
      returnX + 0.016,
      middleZ + 0.02,
      0.024,
      k.middleDepth - 0.04,
      h,
      'black',
      y,
    );
    box(
      `Kitchen appliance tower / ${name} window`,
      returnX + 0.012,
      middleZ + 0.055,
      0.003,
      k.middleDepth - 0.11,
      h - 0.12,
      'glass',
      y + 0.045,
    );
    box(
      `Kitchen appliance tower / ${name} handle`,
      returnX,
      middleZ + 0.07,
      0.022,
      k.middleDepth - 0.14,
      0.016,
      'kitchen_metal',
      y + h - 0.08,
    );
  }
  for (const y of [0.76, 0.86])
    box(
      'Kitchen appliance tower / oven rack',
      returnX + 0.01,
      middleZ + 0.085,
      0.003,
      0.43,
      0.004,
      'kitchen_metal',
      y,
    );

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
