import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import { parseApartmentModel } from '../src/model/parse-model.ts';
import { withKitchenHeight } from '../src/model/kitchen-height.ts';
import { KITCHEN_COUNTER_HEIGHTS } from '../src/model/kitchen-types.ts';
import { GREEN_TILE_COLOR } from '../src/model/finish-presets.ts';
import type { ApartmentModel, ModelPart } from '../src/model/types.ts';

const previous = parseApartmentModel(
  JSON.parse(
    readFileSync(new URL('./fixtures/apartment-doors-2026-09-30.json', import.meta.url), 'utf8'),
  ),
);
const historicalKitchen = parseApartmentModel(
  JSON.parse(
    readFileSync(new URL('./fixtures/apartment-kitchen-2026-09-30.json', import.meta.url), 'utf8'),
  ),
);
const kitchenPart = (part: ModelPart) =>
  part.group === 'furniture' &&
  /^(Kitchen |Induction hob|Hob cooking zone|Refrigerator )/.test(part.name);
const close = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 0.000025, `${actual} != ${expected}`);

test('kitchen rework preserves doors, walls, floors, dining furniture and all non-kitchen geometry', () => {
  const current = historicalKitchen;
  const rest = (model: ApartmentModel) => model.parts.filter((part) => !kitchenPart(part));
  assert.deepEqual(rest(current), rest(previous));
  assert.deepEqual(current.flooring, previous.flooring);
  assert.deepEqual(current.labels, previous.labels);
  assert.deepEqual(current.measurements!.rooms, previous.measurements!.rooms);
  for (const [key, value] of Object.entries(previous.materials))
    assert.deepEqual(current.materials[key], value);
});

test('each height moves the working surfaces and measurements together, preserving fixed cabinets and source data', () => {
  const source = buildApartment();
  const serialized = JSON.stringify(source);
  for (const height of KITCHEN_COUNTER_HEIGHTS) {
    const model = parseApartmentModel(withKitchenHeight(source, height));
    const delta = height - 0.95;
    close(model.kitchen!.worktopHeight, height);
    const top = model.parts.find((part) => part.name.startsWith('Kitchen worktop '))!;
    close(top.pos[1] + top.size[1] / 2, height);
    for (const [index, part] of source.parts.entries()) {
      const next = model.parts[index]!;
      assert.equal(next.name, part.name);
      close(next.pos[0], part.pos[0]);
      close(next.pos[2], part.pos[2]);
      close(next.size[0], part.size[0]);
      close(next.size[2], part.size[2]);
      if (!part.kitchenHeightRule) assert.deepEqual(next, part);
      if (part.kitchenHeightRule === 'lift') {
        close(next.pos[1], part.pos[1] + delta);
        close(next.size[1], part.size[1]);
      }
      if (part.kitchenHeightRule === 'base')
        close(next.pos[1] - next.size[1] / 2, part.pos[1] - part.size[1] / 2);
      if (part.kitchenHeightRule === 'backsplash') {
        close(next.pos[1] + next.size[1] / 2, 1.55);
        close(next.size[1], 1.55 - height);
      }
    }
    for (const prefix of ['Kitchen sink', 'Kitchen mixer', 'Induction hob', 'Hob cooking zone'])
      assert.ok(
        model.parts
          .filter((part) => part.name.startsWith(prefix))
          .every((part) => part.kitchenHeightRule === 'lift'),
        prefix,
      );
    for (const target of model.measurements!.targets) {
      const selected = model.parts.filter((part) => part.measurementId === target.id);
      if (!selected.some((part) => part.kitchenHeightRule)) continue;
      const min = Math.min(...selected.map((part) => part.pos[1] - part.size[1] / 2));
      const max = Math.max(...selected.map((part) => part.pos[1] + part.size[1] / 2));
      close(target.size[1], max - min);
      close(target.origin[1], (max + min) / 2);
    }
  }
  assert.equal(JSON.stringify(source), serialized);
  assert.equal(withKitchenHeight(source, 0.95), source);
  assert.equal(withKitchenHeight(previous, 1), previous);
});

test('the appliance column fits its 600 mm plan segment and all tall cabinets stay at 2600 mm', () => {
  const model = buildApartment();
  const tower = model.parts.filter((part) => part.name.startsWith('Kitchen appliance tower'));
  assert.ok(tower.every((part) => !part.name.includes('oven') && !part.name.includes('microwave')));
  const oven = model.parts.find((part) => part.name === 'Kitchen oven 600')!;
  const hob = model.parts.find((part) => part.name === 'Induction hob')!;
  close(oven.pos[0], hob.pos[0]);
  assert.ok(oven.pos[1] + oven.size[1] / 2 < hob.pos[1]);
  const minZ = Math.min(...tower.map((part) => part.pos[2] - part.size[2] / 2));
  const maxZ = Math.max(...tower.map((part) => part.pos[2] + part.size[2] / 2));
  close(maxZ - minZ, 0.6);
  const fixed = model.parts.filter(
    (part) =>
      part.name.startsWith('Kitchen appliance tower') ||
      part.name.startsWith('Refrigerator ') ||
      part.name.startsWith('Kitchen wall cabinet'),
  );
  assert.ok(fixed.every((part) => !part.kitchenHeightRule));
  for (const prefix of ['Kitchen appliance tower', 'Refrigerator '])
    close(
      Math.max(
        ...fixed
          .filter((part) => part.name.startsWith(prefix))
          .map((part) => part.pos[1] + part.size[1] / 2),
      ),
      2.6,
    );
  assert.equal(model.materials.green_tile![1], GREEN_TILE_COLOR);
  for (const part of model.parts.filter((part) => part.mat === 'green_tile'))
    assert.deepEqual(part.tileSize, [0.1, 0.2]);
});

test('kitchen validation rejects unsupported heights, stray rules and invalid tile dimensions', () => {
  const mutations: ((model: ApartmentModel) => void)[] = [
    (model) => {
      model.kitchen!.worktopHeight = 1.2 as 1;
    },
    (model) => {
      delete model.kitchen;
    },
    (model) => {
      model.kitchen!.version = 2 as 1;
    },
    (model) => {
      model.parts.find((part) => part.kitchenHeightRule)!.kitchenHeightRule = 'invalid' as 'base';
    },
    (model) => {
      model.parts.find((part) => part.tileSize)!.tileSize = [0, 0.2];
    },
    (model) => {
      model.parts.find((part) => part.kitchenHeightRule === 'base')!.size[1] = 0.001;
    },
  ];
  for (const mutate of mutations) {
    const model = buildApartment();
    mutate(model);
    assert.throws(() => parseApartmentModel(model));
  }
  assert.doesNotThrow(() => parseApartmentModel(previous));
});
