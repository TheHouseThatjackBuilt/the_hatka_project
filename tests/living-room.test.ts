import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import { parseApartmentModel } from '../src/model/parse-model.ts';
import { withKitchenHeight } from '../src/model/kitchen-height.ts';
import { KITCHEN_COUNTER_HEIGHTS } from '../src/model/kitchen-types.ts';
import { frameInterior, SHOTS } from '../src/viewer/interior.ts';
import { FoliageGeometry } from '../src/viewer/foliage.tsx';
import { ROOM_LIGHTS } from '../src/viewer/room-light.tsx';

const model = buildApartment();
const reviewedLivingRoom = parseApartmentModel(
  JSON.parse(
    readFileSync(new URL('./fixtures/apartment-living-2026-12-14.json', import.meta.url), 'utf8'),
  ),
);
const firstLivingRoom = parseApartmentModel(
  JSON.parse(
    readFileSync(new URL('./fixtures/apartment-living-2026-12-13.json', import.meta.url), 'utf8'),
  ),
);
const previous = parseApartmentModel(
  JSON.parse(
    readFileSync(new URL('./fixtures/apartment-kitchen-2026-09-30.json', import.meta.url), 'utf8'),
  ),
);
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.00001, `${a} != ${b}`);

test('living room update preserves other rooms, fixed structure, clearances and floor assignments', () => {
  const room =
    /^(Sofa |TV console |Projector screen|Living |Coffee decor |Console |Dining |Kitchen (base [24]|worktop |sink |mixer|appliance tower|oven |track )|Lounge |Counter decor |Window garden |North window 1 mullion)/;
  const unchanged = (data: typeof model) => data.parts.filter((p) => !room.test(p.name));
  assert.deepEqual(unchanged(firstLivingRoom), unchanged(previous));
  assert.deepEqual(model.flooring, previous.flooring);
  assert.deepEqual(model.labels, previous.labels);
  assert.deepEqual(model.measurements!.rooms, previous.measurements!.rooms);
  assert.equal(reviewedLivingRoom.measurements!.targets.length, 164);
  for (const [key, material] of Object.entries(previous.materials))
    assert.deepEqual(model.materials[key], material);
  for (const id of Object.keys(ROOM_LIGHTS))
    assert.ok(
      model.measurements!.targets.some((t) => t.id === id),
      id,
    );
  const coffee = model.measurements!.targets.find((t) => t.id === 'living-table')!;
  assert.equal(coffee.diameter, undefined);
  close(coffee.size[0], 0.5);
  close(coffee.size[2], 0.86);
  const sofa = model.measurements!.targets.find((t) => t.id === 'sofa')!;
  assert.ok(coffee.origin[2] - coffee.size[2] / 2 > sofa.origin[2] + sofa.size[2] / 2);
});

test('only the two pet bowls and oven surround differ from the first living room export', () => {
  const other = (id?: string) => !['pet-bowl-1', 'pet-bowl-2', 'kitchen-base-4'].includes(id ?? '');
  const rest = (a: typeof model) => ({
    ...a,
    parts: a.parts.filter((p) => other(p.measurementId)),
    measurements: {
      ...a.measurements,
      targets: a.measurements!.targets.filter((t) => other(t.id)),
    },
  });
  assert.deepEqual(rest(reviewedLivingRoom), rest(firstLivingRoom));
  assert.deepEqual(
    model.parts.filter((p) => p.name === 'Kitchen base 4 / stile').map((p) => p.size[0]),
    [0.039, 0.025],
  );
  assert.deepEqual(
    model.parts.filter((p) => p.name === 'Pet bowl recess').map((p) => p.pos[0]),
    [0.495, 0.666],
  );
});

test('sink opening, bowl, movable counter decor and oven stay aligned at all three heights', () => {
  for (const height of KITCHEN_COUNTER_HEIGHTS) {
    const { parts } = withKitchenHeight(model, height);
    const bowl = parts.find((p) => p.name === 'Kitchen sink bowl')!;
    const oven = parts.find((p) => p.name === 'Kitchen oven 600')!;
    const hob = parts.find((p) => p.name === 'Induction hob')!;
    const worktop = parts.filter((p) => p.measurementId === 'kitchen-worktop');
    assert.equal(worktop.length, 4);
    for (const p of worktop) {
      close(p.pos[1] + p.size[1] / 2, height);
      assert.ok(
        [0, 2].some(
          (axis) =>
            Math.abs(p.pos[axis]! - bowl.pos[axis]!) >=
            (p.size[axis]! + bowl.size[axis]!) / 2 - 1e-6,
        ),
      );
    }
    close(bowl.pos[1] - bowl.size[1] / 2, height - 0.172);
    close(hob.pos[0], oven.pos[0]);
    assert.ok(oven.pos[1] + oven.size[1] / 2 < height - 0.035);
    close(
      Math.min(
        ...parts
          .filter((p) => p.measurementId === 'counter-decor')
          .map((p) => p.pos[1] - p.size[1] / 2),
      ),
      height,
    );
  }
});

test('all interior cameras keep their target centred on desktop and phones', () => {
  const camera = new PerspectiveCamera(55, 1, 0.025, 50);
  assert.equal(new Set(SHOTS.map((s) => s.id)).size, 34);
  for (const shot of SHOTS)
    for (const aspect of [320 / 740, 390 / 844, 844 / 390, 1440 / 900]) {
      frameInterior(camera, shot.id, aspect);
      const [x, y, z] = shot.aim;
      const projected = new Vector3(x, y, z).project(camera);
      close(projected.x, 0);
      close(projected.y, 0);
      assert.ok(Math.abs(projected.z) < 1);
    }
});

test('foliage is deterministic, bounded by the measurement proxy and cheaper in overview', () => {
  for (const id of ['window-garden', 'living-garden', 'dining-vase']) {
    const part = model.parts.find(
      (p) => p.measurementId === id && (p.name.includes('foliage') || p.name.endsWith('spray')),
    )!;
    const detail = new FoliageGeometry(part),
      again = new FoliageGeometry(part),
      overview = new FoliageGeometry(part, true);
    try {
      assert.deepEqual(detail.attributes.position!.array, again.attributes.position!.array);
      assert.ok(overview.attributes.position!.count < detail.attributes.position!.count);
      for (const geo of [detail, overview]) {
        assert.ok(
          geo.attributes.position!.array.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.50001),
        );
        assert.ok(geo.attributes.normal!.array.every(Number.isFinite));
      }
    } finally {
      detail.dispose();
      again.dispose();
      overview.dispose();
    }
  }
});
