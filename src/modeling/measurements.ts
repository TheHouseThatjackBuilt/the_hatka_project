import type {
  ModelMeasurements,
  MeasurementTarget,
  PlanRegion,
} from '../model/measurement-types.ts';
import type { ModelPart } from '../model/types.ts';
import { makeMeasurementTarget } from './core/measurement-target.ts';
import { PLAN } from './plan.ts';
import { CEILING_HEIGHT } from './core/builder.ts';
import { DOOR_ASSEMBLIES } from './shell/doors.ts';
import { PET_BOWL_XS } from './rooms/living-room.ts';

const PLAN_SOURCE = 'габарит геометрии по проектному плану; декоративные детали схематичны';
const RENDER = 'приближение по рендерам кухни-гостиной, 13.12.2026';
const BATH_RENDER = 'визуальное приближение по рендерам санузлов 28–49, 14.12.2026';
const SCHEMATIC = 'схематичная геометрия модели';
/** Explicit generation-time selectors. Runtime selection only uses serialized IDs. */
export function buildMeasurements(parts: ModelPart[]): ModelMeasurements {
  const targets: MeasurementTarget[] = [];
  function add(
    id: string,
    label: string,
    prefixes: string[],
    rotation = 0,
    source = PLAN_SOURCE,
    diameter?: number,
  ) {
    const selected = parts.filter(
      (p) => p.group === 'furniture' && prefixes.some((prefix) => p.name.startsWith(prefix)),
    );
    targets.push(
      makeMeasurementTarget(selected, {
        id,
        label,
        kind: 'object',
        rotation,
        planSource: source,
        heightSource: source === RENDER || source === BATH_RENDER ? source : SCHEMATIC,
        ...(diameter === undefined ? {} : { diameter }),
      }),
    );
  }
  const objects: [string, string, string[], number?, string?][] = [
    ['sofa', 'Диван', ['Sofa ']],
    ['tv-console', 'ТВ-тумба', ['TV console ']],
    ['projector-screen', 'Экран проектора', ['Projector screen'], 0, SCHEMATIC],
    ['kitchen-worktop', 'Столешница кухни', ['Kitchen worktop ']],
    ['kitchen-sink', 'Кухонная мойка', ['Kitchen sink '], 0, SCHEMATIC],
    ['kitchen-mixer', 'Кухонный смеситель', ['Kitchen mixer'], 0, SCHEMATIC],
    ['hob', 'Варочная панель', ['Induction hob', 'Hob cooking zone'], 0, SCHEMATIC],
    ['kitchen-corner', 'Угловой модуль кухни', ['Kitchen corner return'], Math.PI / 2],
    ['kitchen-return', 'Высокий шкаф', ['Kitchen appliance tower '], Math.PI / 2],
    ['kitchen-return-top', 'Боковая столешница', ['Kitchen return worktop'], Math.PI / 2],
    ['fridge', 'Холодильник', ['Refrigerator '], Math.PI / 2],
    [
      'kitchen-backsplash-main',
      'Фартук кухни · основная стена',
      ['Kitchen backsplash main'],
      0,
      SCHEMATIC,
    ],
    [
      'kitchen-backsplash-return',
      'Фартук кухни · угол',
      ['Kitchen backsplash return'],
      Math.PI / 2,
      SCHEMATIC,
    ],
    ['kitchen-light', 'Подсветка кухни', ['Kitchen undercabinet light'], 0, SCHEMATIC],
    [
      'study-desk',
      'Г-образный стол кабинета',
      ['Study south desktop', 'Study west desktop', 'Study desk '],
    ],
    [
      'study-chair-west',
      'Кресло кабинета · у левого стола',
      ['Study chair west desk '],
      -Math.PI / 2,
      SCHEMATIC,
    ],
    [
      'study-chair-south',
      'Кресло кабинета · у длинного стола',
      ['Study chair south desk '],
      0,
      SCHEMATIC,
    ],
    ['study-window-cabinet', 'Подоконная тумба кабинета', ['Study window cabinet'], Math.PI / 2],
    ['study-upper', 'Навесные шкафы кабинета', ['Study south overhead cabinets']],
    ['study-plants', 'Фитостена кабинета', ['Study plant wall '], Math.PI / 2],
    ['hall-wardrobe', 'Шкаф холла', ['Hall wardrobe ']],
    ['hall-shallow', 'Боковой шкаф холла', ['Hall shallow cupboard'], Math.PI / 2],
    ['utility-base', 'Тумба хозблока', ['Utility base cupboard ', 'Utility worktop']],
    ['laundry-cabinet', 'Корпус шкафа для техники', ['Laundry utility ']],
    ['washing-machine', 'Стиральная машина', ['Washing machine'], 0, SCHEMATIC],
    ['dryer', 'Сушильная машина', ['Tumble dryer'], 0, SCHEMATIC],
    ['utility-storage', 'Нижнее хранение хозблока', ['Utility lower storage']],
    ['hall-console', 'Консоль прихожей', ['Hall console'], Math.PI / 2],
    ['entrance-bench', 'Банкетка прихожей', ['Entrance bench '], Math.PI / 2],
    ['main-bath', 'Ванна большого санузла', ['Bathroom 1 bathtub ']],
    [
      'main-vanity',
      'Тумба большого санузла со столешницей',
      ['Bathroom 1 west vanity', 'Bathroom 1 stone top'],
      Math.PI / 2,
    ],
    ['main-toilet', 'Унитаз большого санузла', ['Bathroom 1 WC '], 0, SCHEMATIC],
    ['main-installation', 'Инсталляция большого санузла', ['Bathroom 1 installation shelf']],
    ['bath-curtain-rod', 'Карниз шторы ванной', ['Bathroom 1 bath curtain rod'], 0, SCHEMATIC],
    ['ensuite-toilet', 'Унитаз малого санузла', ['Ensuite WC '], 0, SCHEMATIC],
    ['main-cosmetics', 'Флаконы на тумбе', ['Bath cosmetics '], 0, BATH_RENDER],
    [
      'main-accessories',
      'Гигиенический душ и ёршик ванной',
      ['Bathroom 1 accessories '],
      0,
      BATH_RENDER,
    ],
    [
      'ensuite-accessories',
      'Гигиенический душ и ёршик душевой',
      ['Ensuite accessories '],
      0,
      BATH_RENDER,
    ],
    ['main-basin', 'Накладная раковина и смеситель', ['Bath basin '], 0, BATH_RENDER],
    ['main-mirror', 'Зеркало', ['Bath mirror '], 0, BATH_RENDER],
    ['main-sconces', 'Светильники у зеркала', ['Bath sconces '], 0, BATH_RENDER],
    ['main-storage', 'Шкаф и открытые полки', ['Bath storage '], 0, BATH_RENDER],
    ['main-towel', 'Полотенцесушитель ванной', ['Bath towel '], 0, BATH_RENDER],
    ['main-taps', 'Смеситель и лейка ванны', ['Bath taps '], 0, BATH_RENDER],
    ['main-ledge', 'Полки над ванной', ['Bath ledge '], 0, BATH_RENDER],
    ['main-curtain', 'Штора ванной', ['Bath curtain '], 0, BATH_RENDER],
    ['main-light', 'Свет на потолке ванной', ['Bath ceiling '], 0, BATH_RENDER],
    ['main-north', 'Облицовка над ванной', ['Bath north '], 0, BATH_RENDER],
    ['main-west', 'Облицовка у тумбы', ['Bath west '], 0, BATH_RENDER],
    ['main-east', 'Облицовка у двери', ['Bath east '], 0, BATH_RENDER],
    [
      'ensuite-shower',
      'Душевая зона с поддоном',
      ['Ensuite shower '],
      0,
      'зона 820 × 1499 мм на общем плане квартиры, душевая по рендерам 28–37',
    ],
    ['ensuite-screen', 'Стеклянное ограждение', ['Ensuite screen '], 0, BATH_RENDER],
    ['ensuite-blocks', 'Зелёные стеклоблоки', ['Ensuite blocks '], 0, BATH_RENDER],
    ['ensuite-fittings', 'Верхний и ручной душ', ['Ensuite fittings '], 0, BATH_RENDER],
    ['ensuite-controls', 'Управление душем', ['Ensuite controls '], 0, BATH_RENDER],
    ['ensuite-niches', 'Ниши душевой', ['Ensuite niches '], 0, BATH_RENDER],
    ['ensuite-cupboard', 'Шкаф над инсталляцией', ['Ensuite cupboard '], 0, BATH_RENDER],
    ['ensuite-towel', 'Полотенцесушитель душевой', ['Ensuite towel '], 0, BATH_RENDER],
    ['ensuite-light', 'Свет на потолке душевой', ['Ensuite ceiling '], 0, BATH_RENDER],
    ['ensuite-west', 'Белая плитка у входа', ['Ensuite west '], 0, BATH_RENDER],
    ['ensuite-east', 'Оливковая плитка у стеклоблоков', ['Ensuite east '], 0, BATH_RENDER],
    ['ensuite-south', 'Облицовка у душа', ['Ensuite south '], 0, BATH_RENDER],
    ['ensuite-north', 'Облицовка у входа', ['Ensuite north '], 0, BATH_RENDER],
    ['ensuite-floor', 'Плитка перед душевой', ['Ensuite dry '], 0, BATH_RENDER],
    ['ensuite-installation', 'Инсталляция малого санузла', ['Ensuite installation shelf']],
    ['cloak-north', 'Северный шкаф гардеробной', ['Cloakroom north storage']],
    [
      'cloak-clothes',
      'Открытый шкаф с одеждой',
      ['Cloakroom clothes ', 'Cloakroom open rail', 'Cloakroom hanging garment'],
    ],
    ['cloak-west', 'Боковой шкаф гардеробной', ['Cloakroom west storage'], Math.PI / 2],
    ['cloak-south', 'Южный шкаф гардеробной', ['Cloakroom south storage']],
    ['robot-dock', 'Док робота-пылесоса', ['Robot vacuum dock'], 0, SCHEMATIC],
    ['bed', 'Кровать', ['Bed ', 'Bedroom pillow']],
    ['bedroom-storage', 'Хранение у стола спальни', ['Bedroom north storage']],
    ['bedroom-desk', 'Стол спальни', ['Bedroom desk']],
    ['bedroom-chair', 'Стул спальни', ['Bedroom chair '], Math.PI, SCHEMATIC],
    ['bedroom-curtains', 'Шторы спальни', ['Bedroom curtain pleat'], 0, SCHEMATIC],
    ['plant-rack', 'Стеллаж с растениями', ['Plant rack '], 0, SCHEMATIC],
  ];
  for (const args of objects) add(...args);
  for (const [id, label, prefix] of [
    ['oven', 'Духовой шкаф', 'Kitchen oven '],
    ['counter-decor', 'Посуда и лимоны', 'Counter decor '],
    ['dining-vase', 'Ваза с ветками', 'Dining vase '],
    ['dining-pendants', 'Подвесы над столом', 'Dining pendant '],
    ['dining-shelf', 'Полка для чашек', 'Dining shelf '],
    ['projector', 'Проектор', 'Living projector '],
    ['console-decor', 'Декор тумбы', 'Console decor '],
    ['console-lamp', 'Настольная лампа', 'Console lamp '],
    ['coffee-decor', 'Декор столика', 'Coffee decor '],
    ['living-garden', 'Фитостена', 'Living garden '],
    ['window-garden', 'Растения на окне гостиной', 'Window garden '],
    ['dining-green', 'Растение в столовой', 'Dining plants '],
    ['ac', 'Кондиционер в гостиной', 'Lounge AC '],
    ['sconce', 'Бра в гостиной', 'Lounge sconce '],
    ['lounge-track', 'Светильники гостиной', 'Lounge track '],
    ['cook-track', 'Трек кухни', 'Kitchen track '],
    ['lounge-reveal', 'Откосы гостиной', 'Lounge reveal '],
    ['dining-reveal', 'Откосы столовой', 'Dining reveal '],
    ['lounge-shade', 'Римская штора гостиной', 'Lounge shade '],
    ['dining-shade', 'Римская штора столовой', 'Dining shade '],
  ] as const)
    add(id, label, [prefix], 0, RENDER);
  add(
    'living-table',
    'Журнальный столик',
    ['Living side table '],
    0,
    'ширина 500 мм по плану, длина и форма приближены по рендерам 4–8',
  );
  add(
    'dining-table',
    'Обеденный стол',
    ['Dining tabletop ', 'Dining central leg', 'Dining base'],
    0,
    PLAN_SOURCE,
    PLAN.kitchen.dining.diameter,
  );
  for (const [side, label, angle] of [
    ['west', 'западный', Math.PI / 2],
    ['east', 'восточный', -Math.PI / 2],
    ['south', 'южный', Math.PI],
  ] as const)
    add(
      `dining-chair-${side}`,
      `Обеденный стул · ${label}`,
      [`Dining chair ${side} `],
      angle,
      SCHEMATIC,
    );
  for (let i = 1; i <= 4; i++)
    add(`kitchen-base-${i}`, `Кухонный модуль ${i}${i === 1 ? ' · посудомойка' : ''}`, [
      `Kitchen base ${i}`,
    ]);
  for (let i = 1; i <= 5; i++)
    add(
      `kitchen-upper-${i}`,
      `Навесной шкаф кухни ${i}`,
      [`Kitchen wall cabinet ${i}`],
      0,
      SCHEMATIC,
    );
  for (const target of targets) {
    if (target.id === 'sofa') target.heightSource = RENDER;
    if (target.id.startsWith('kitchen-') || ['fridge', 'hob'].includes(target.id))
      target.heightSource =
        'указания пользователя 2026-09-30: столешница 950 мм, верх гарнитура 2600 мм, низ навесных 1550 мм; детализация по рендерам приближённая';
  }
  for (const side of ['west', 'east'])
    add(`bedside-${side}`, `Прикроватная тумба · ${side === 'west' ? 'левая' : 'правая'}`, [
      `Bedside table ${side} `,
    ]);
  for (const [i, x] of PET_BOWL_XS.entries()) {
    const selected = parts.filter(
      (p) => p.name.startsWith('Pet bowl') && Math.abs(p.pos[0] - x) < 1e-6,
    );
    targets.push(
      makeMeasurementTarget(selected, {
        id: `pet-bowl-${i + 1}`,
        label: `Миска ${i + 1}`,
        kind: 'object',
        planSource: SCHEMATIC,
        heightSource: SCHEMATIC,
      }),
    );
  }
  for (const [i, x] of PLAN.bedroom.bedside.xs.entries()) {
    const selected = parts.filter(
      (p) =>
        p.name.startsWith('Bedside light ') &&
        Math.abs(p.pos[0] - (x + PLAN.bedroom.bedside.width / 2)) < 1e-5,
    );
    targets.push(
      makeMeasurementTarget(selected, {
        id: `bedside-light-${i + 1}`,
        label: `Прикроватный светильник ${i + 1}`,
        kind: 'object',
        planSource: SCHEMATIC,
        heightSource: SCHEMATIC,
      }),
    );
  }
  const occurrences = new Map<string, number>();
  let wallIndex = 0;
  for (const part of parts.filter((p) => p.group === 'walls')) {
    const key = part.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const count = (occurrences.get(key) ?? 0) + 1;
    occurrences.set(key, count);
    targets.push(
      makeMeasurementTarget([part], {
        id: `wall-${key}-${count}`,
        label: `Стена · участок ${++wallIndex}`,
        kind: 'wall',
        rotation: part.size[2] > part.size[0] ? Math.PI / 2 : 0,
        planSource: 'участок стены модели по проектному плану',
        heightSource:
          Math.abs(part.size[1] - CEILING_HEIGHT) < 1e-6
            ? '2700 мм по принятому условию'
            : 'схематичный участок стены или перемычка',
      }),
    );
  }
  let doorIndex = 0;
  for (const assembly of DOOR_ASSEMBLIES) {
    const selected = parts.filter(
      (p) => p.group === 'doors' && p.name.startsWith(`${assembly.prefix} `),
    );
    targets.push(
      makeMeasurementTarget(selected, {
        id: assembly.id,
        label: assembly.label,
        kind: 'object',
        rotation: assembly.rotation,
        planSource:
          'существующий проём по проектному плану; сечения, зазоры и фурнитура — визуальное приближение по референсу, разрешённое 2026-09-30; не размер светового прохода',
        heightSource:
          'указание пользователя 2026-09-30: скрытое полотно 2400 мм, стеклянная группа 2550 мм; фурнитура и зазоры схематичны',
      }),
    );
  }
  targets.push(
    makeMeasurementTarget(
      parts.filter((p) => p.group === 'doors' && p.name.startsWith('Ensuite door ')),
      {
        id: 'door-ensuite',
        label: 'Дверь душевой',
        kind: 'object',
        planSource: 'проём по плану, закрытое полотно по рендерам 30–31',
        heightSource: SCHEMATIC,
      },
    ),
  );
  for (const part of parts.filter(
    (p) => p.group === 'doors' && !p.measurementId && !p.name.endsWith(' hinge'),
  )) {
    const selected = parts.filter(
      (p) => p.group === 'doors' && (p.name === part.name || p.name === `${part.name} hinge`),
    );
    targets.push(
      makeMeasurementTarget(selected, {
        id: `door-${part.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        label: `Полотно двери · ${++doorIndex}`,
        kind: 'object',
        rotation: part.rot,
        planSource: 'полотно и петли модели; не размер проёма',
        heightSource: SCHEMATIC,
      }),
    );
  }
  for (const [i, prefix] of [
    'North window 1',
    'North window 2',
    'North window 3',
    'East study wall',
    'Balcony fixed glazing',
  ].entries()) {
    const selected = parts.filter((p) => p.group === 'windows' && p.name.startsWith(prefix));
    targets.push(
      makeMeasurementTarget(selected, {
        id: `window-${i + 1}`,
        label: i < 3 ? `Северное окно ${i + 1}` : i === 3 ? 'Окно кабинета' : 'Остекление балкона',
        kind: 'object',
        rotation: i < 3 ? 0 : Math.PI / 2,
        planSource: 'рама и подоконник модели; не размер проёма',
        heightSource: SCHEMATIC,
      }),
    );
  }
  const unclassified = parts.filter((p) => p.group === 'furniture' && !p.measurementId);
  if (unclassified.length)
    throw new Error(
      `Unclassified measurement furniture: ${unclassified.map((p) => p.name).join(', ')}`,
    );
  const rect = (x: number, z: number, w: number, d: number): PlanRegion => ({
    outer: [
      [x, z],
      [x + w, z],
      [x + w, z + d],
      [x, z + d],
    ],
  });
  const bathroom = PLAN.mainBathroom,
    ensuite = PLAN.ensuite;
  const specs: [string, string, PlanRegion][] = [
    ['study', 'Кабинет', rect(PLAN.study.west, 0, PLAN.study.width, PLAN.study.south)],
    [
      'bedroom',
      'Спальня',
      rect(
        PLAN.bedroom.west,
        PLAN.transverseWall.south,
        PLAN.exterior.east - PLAN.bedroom.west,
        PLAN.exterior.bedroomSouth - PLAN.transverseWall.south,
      ),
    ],
    [
      'main-bathroom',
      'Большой санузел',
      rect(
        bathroom.west,
        bathroom.north,
        bathroom.width,
        bathroom.bathDepth +
          bathroom.vanityGap +
          bathroom.vanityLength +
          bathroom.installationDepth,
      ),
    ],
    [
      'ensuite',
      'Малый санузел',
      rect(
        ensuite.west,
        ensuite.north,
        ensuite.toiletWidth + ensuite.bathWidth,
        ensuite.south - ensuite.north,
      ),
    ],
  ];
  return {
    version: 1,
    targets,
    rooms: specs.map(([id, label, region]) => ({
      id: `room-${id}`,
      label,
      region,
      height: CEILING_HEIGHT,
      source: 'по внутренним граням стен модели, проектный план; проёмы замкнуты в плоскости стены',
      heightSource: '2700 мм по принятому условию',
    })),
  };
}
