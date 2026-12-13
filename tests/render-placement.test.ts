import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import { worldRegions } from '../src/model/measurement-math.ts';
import { withChairPose } from '../docs/assets/render-stage-1/placement.ts';

test('placement base is the same immutable model', () => {
  const model = buildApartment();
  assert.equal(withChairPose(model, 'base'), model);
});

test('moved chair translates every member and its measurement footprint', () => {
  const model = buildApartment();
  const moved = withChairPose(model, 'moved');
  const before = model.parts.filter((part) => part.measurementId === 'dining-chair-south');
  const after = moved.parts.filter((part) => part.measurementId === 'dining-chair-south');
  assert.equal(after.length, before.length);
  before.forEach((part, index) => {
    const next = after[index]!;
    assert.equal(next.pos[0], part.pos[0]);
    assert.equal(next.pos[1], part.pos[1]);
    assert.ok(Math.abs(next.pos[2] - part.pos[2] - 0.4) < 1e-12);
    assert.equal(next.rot, part.rot);
  });
  const beforeTarget = model.measurements!.targets.find(
    (target) => target.id === 'dining-chair-south',
  )!;
  const afterTarget = moved.measurements!.targets.find(
    (target) => target.id === 'dining-chair-south',
  )!;
  assert.ok(Math.abs(afterTarget.origin[2] - beforeTarget.origin[2] - 0.4) < 1e-12);
  assert.deepEqual(
    worldRegions(afterTarget).map((region) => region.outer.length),
    worldRegions(beforeTarget).map((region) => region.outer.length),
  );
  assert.equal(model.parts.find((part) => part.name === 'Dining chair south seat')!.pos[2], 1.038);
});

test('turned chair rotates around its original seat pivot after the move', () => {
  const model = buildApartment();
  const turned = withChairPose(model, 'turned');
  const seat = model.parts.find((part) => part.name === 'Dining chair south seat')!;
  const turnedSeat = turned.parts.find((part) => part.name === 'Dining chair south seat')!;
  assert.ok(Math.abs(turnedSeat.pos[0] - seat.pos[0]) < 1e-12);
  assert.ok(Math.abs(turnedSeat.pos[2] - seat.pos[2] - 0.4) < 1e-12);
  const leg = model.parts.find((part) => part.name === 'Dining chair south leg')!;
  const turnedLeg = turned.parts.find((part) => part.name === 'Dining chair south leg')!;
  assert.ok(Math.abs(turnedLeg.pos[0] - (seat.pos[0] + (leg.pos[2] - seat.pos[2]))) < 1e-12);
  assert.ok(Math.abs(turnedLeg.pos[2] - (seat.pos[2] - (leg.pos[0] - seat.pos[0]) + 0.4)) < 1e-12);
  assert.equal(turnedLeg.rot, leg.rot + Math.PI / 2);
  const target = turned.measurements!.targets.find((item) => item.id === 'dining-chair-south')!;
  assert.equal(target.rotation, Math.PI + Math.PI / 2);
  assert.equal(
    model.measurements!.targets.find((item) => item.id === 'dining-chair-south')!.rotation,
    Math.PI,
  );
});
