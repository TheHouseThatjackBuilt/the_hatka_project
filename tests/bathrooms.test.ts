import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import { parseApartmentModel } from '../src/model/parse-model.ts';
import { catalog, palette } from '../src/viewer/editor.ts';
import { INTERIORS, interiorRoom, stepView } from '../src/viewer/interior.ts';
import { buildWallCutIndex, evaluateAutoWallCut } from '../src/viewer/wall-cut.ts';

const model = parseApartmentModel(buildApartment());
const old = parseApartmentModel(
  JSON.parse(
    readFileSync(new URL('./fixtures/apartment-living-2026-12-14.json', import.meta.url), 'utf8'),
  ),
);
const targets = new Map(model.measurements!.targets.map((t) => [t.id, t]));
const parts = (id: string) => model.parts.filter((part) => part.measurementId === id);
test('only bathroom objects, the ensuite door and eight finishes changed', () => {
  const other = (id = '') => !/^(main-|ensuite-|bath-curtain-rod|door-ensuite)/.test(id);
  const outside = (m: typeof model) => ({
    ...m,
    parts: m.parts.filter((p) => other(p.measurementId)),
    materials: Object.fromEntries(
      Object.entries(m.materials).filter(([k]) => !k.startsWith('bath_')),
    ),
    measurements: {
      ...m.measurements,
      targets: m.measurements!.targets.filter((t) => other(t.id)),
    },
  });
  assert.deepEqual(outside(model), outside(old));
  assert.equal(Object.keys(model.materials).length, Object.keys(old.materials).length + 8);
  assert.equal(model.measurements!.targets.length, 190);
});
test('sheet 09 footprint holds a shower, with a single tub and basin in the other room', () => {
  for (const old of ['ensuite-bath', 'main-basin-north', 'main-basin-south'])
    assert.ok(!targets.has(old));
  assert.ok(
    model.parts
      .filter((p) => p.name.includes('bathtub'))
      .every((p) => p.measurementId === 'main-bath'),
  );
  const footprint = (id: string) =>
    targets
      .get(id)!
      .size.filter((_, i) => i !== 1)
      .map((v) => Math.round(v * 1000));
  assert.deepEqual(footprint('main-bath'), [1835, 800]);
  assert.deepEqual(footprint('ensuite-shower'), [820, 1499]);
  for (const id of ['main-toilet', 'ensuite-toilet']) assert.deepEqual(footprint(id), [350, 560]);
  assert.equal(parts('main-basin').filter((p) => p.name.endsWith('drain')).length, 1);
  assert.equal(parts('ensuite-screen').filter((p) => p.mat === 'showerglass').length, 2);
  assert.equal(parts('ensuite-blocks').length, 26);
  assert.ok(parts('ensuite-fittings').some((p) => p.name.endsWith('rain head')));
  assert.equal(parts('main-sconces').filter((p) => p.mat === 'sconce').length, 2);
  assert.equal(parts('main-vanity').filter((p) => p.name.endsWith('cutout')).length, 3);
  const items = catalog(model);
  for (const id of ['main-vanity', 'main-storage', 'ensuite-cupboard'])
    assert.ok(palette(items.find((o) => o.id === id)!));
});
test('bathroom finishes follow the actual wall through focus changes and camera rotation', () => {
  const index = buildWallCutIndex(model);
  const hosts = [
    ['West exterior', ['main-west', 'main-mirror', 'main-sconces', 'main-ledge']],
    ['Bathroom 1 north wall', ['main-north', 'main-taps']],
    ['Bathroom 1 east wall upper', ['main-east']],
    ['Bathroom 1 east wall lower', ['main-east']],
    ['Bathroom 1 east wall lintel', ['main-east']],
    ['Bathroom 1 south wall', ['main-storage', 'main-towel']],
    [
      'South utility exterior',
      ['ensuite-south', 'ensuite-niches', 'ensuite-fittings', 'ensuite-cupboard'],
    ],
    ['Bedroom ensuite partition', ['ensuite-east', 'ensuite-blocks', 'ensuite-controls']],
    ['Bedroom sliding pocket cheek', ['ensuite-east', 'ensuite-blocks']],
    ['Ensuite west wall', ['ensuite-west', 'ensuite-towel']],
    ['Ensuite north wall right', ['ensuite-north']],
    ['Ensuite north wall lintel', ['ensuite-north']],
  ] as const;
  const matches = hosts.map(([name, ids]) => {
    const wall = model.parts.findIndex((part) => part.name === name);
    assert.notEqual(wall, -1, name);
    const attached = ids.flatMap((id) => {
      const indices = model.parts.flatMap((part, i) => (part.measurementId === id ? [i] : []));
      assert.ok(indices.length, id);
      return indices;
    });
    return { name, wall, attached, states: new Set<boolean>() };
  });
  let previous: ReturnType<typeof evaluateAutoWallCut> | undefined;
  for (const camDir of [
    [0.99, 0.1],
    [0.99, -0.1],
    [0, -1],
    [-1, 0],
    [0, 1],
    [1, 0],
  ] as const) {
    for (const aim of [
      [0.9, 4.55],
      [3.7, 1.85],
      [4.3, 4.76],
      [5.6, 5.6],
      [8, 5],
      [2.6, 4.4],
      [1, 6.4],
    ] as const) {
      const state = evaluateAutoWallCut(index, { camDir, aim, zoom: 2 }, previous);
      previous = state;
      for (const { name, wall, attached, states } of matches) {
        const cut = state.isPartCut(wall);
        states.add(cut);
        for (const i of attached)
          assert.equal(
            state.isPartCut(i),
            cut,
            [model.parts[i]!.name, name, state.focusRoom, camDir].join(' / '),
          );
      }
    }
  }
  for (const { name, states } of matches) assert.equal(states.size, 2, name);
});
test('navigation stays in the active room and includes each of the 22 supplied compositions', () => {
  const ids = new Set(
    INTERIORS.slice(1).flatMap((room) => room.shots.map((s) => Number(s.id.split('-')[1]))),
  );
  for (let i = 28; i <= 49; i++) assert.ok(ids.has(i));
  for (const room of INTERIORS) {
    assert.equal(stepView(room.value, -1), room.shots.at(-1)!.id);
    assert.equal(stepView(room.shots.at(-1)!.id, 1), room.value);
    for (const shot of room.shots) assert.equal(interiorRoom(shot.id), room);
  }
});
