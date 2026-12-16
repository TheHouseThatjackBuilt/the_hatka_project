import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { extend } from '@react-three/fiber';
import * as THREE from 'three';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import { PLAN } from '../src/modeling/plan.ts';
import { ApartmentScene, type SceneAutoCutController } from '../src/viewer/ApartmentScene.tsx';
import { createCameraController } from '../src/viewer/camera.ts';
import { ObjectHighlight } from '../src/viewer/ObjectHighlight.tsx';
import { DEFAULT_VIEWER_OPTIONS } from '../src/viewer/options.ts';
import { AUTO_CUT_HEIGHT, UNCLIPPED_CUT_HEIGHT } from '../src/viewer/cut-height.ts';
import { pickMeasurementSurface, PICK_LAYER } from '../src/viewer/measurement-picking.ts';
import type { ApartmentMesh } from '../src/viewer/types.ts';
import {
  buildWallCutIndex,
  evaluateAutoWallCut,
  DEFAULT_AUTO_CUT_POSE,
  roomAtPoint,
  isOutsideEnvelope,
  CUT_ROOM_LABELS,
  type AutoCutPose,
  type CutRoomId,
} from '../src/viewer/wall-cut.ts';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
extend({
  Group: THREE.Group,
  Mesh: THREE.Mesh,
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  HemisphereLight: THREE.HemisphereLight,
  DirectionalLight: THREE.DirectionalLight,
  PointLight: THREE.PointLight,
});

const model = buildApartment();
const wallCutIndex = buildWallCutIndex(model);

const partIndexByName = (name: string) => {
  const index = model.parts.findIndex((p) => p.name === name);
  assert.notEqual(index, -1, `Expected part named "${name}"`);
  return index;
};

const partIndicesByMeasurementId = (id: string) => {
  const indices = model.parts.flatMap((p, i) => (p.measurementId === id ? [i] : []));
  assert.ok(indices.length > 0, `Expected parts with measurementId "${id}"`);
  return indices;
};

// Aim across the bathroom / kitchen partition to exercise both spans and their doorway.
const southLiving = { ...DEFAULT_AUTO_CUT_POSE, aim: [3.04, 1.65] as const };
const poseForAngle = (
  angle: number,
  aim: readonly [number, number] = DEFAULT_AUTO_CUT_POSE.aim,
  zoom = 1,
): AutoCutPose => ({
  camDir: [Math.sin(angle), Math.cos(angle)],
  aim,
  zoom,
});

test('room bounds, envelope check and wall-cut index classification are complete', () => {
  const roomCenters: [CutRoomId, number, number][] = [
    ['living', 4.5, 1.5],
    ['study', PLAN.study.west + PLAN.study.width / 2, PLAN.study.south / 2],
    [
      'bedroom',
      (PLAN.bedroom.west + PLAN.exterior.east) / 2,
      (PLAN.transverseWall.south + PLAN.exterior.bedroomSouth) / 2,
    ],
    [
      'bath',
      PLAN.mainBathroom.width / 2,
      PLAN.mainBathroom.north +
        (PLAN.mainBathroom.bathDepth +
          PLAN.mainBathroom.vanityGap +
          PLAN.mainBathroom.vanityLength +
          PLAN.mainBathroom.installationDepth) /
          2,
    ],
    ['cloak', PLAN.cloakroom.width / 2, 6.8],
    [
      'entry',
      (PLAN.mainBathroom.width + PLAN.mainBathroom.partition + PLAN.exterior.entranceEast) / 2,
      5.5,
    ],
    ['hall', 4.5, 4.2],
    [
      'ensuite',
      PLAN.ensuite.west + (PLAN.ensuite.toiletWidth + PLAN.ensuite.bathWidth) / 2,
      (PLAN.ensuite.north + PLAN.ensuite.south) / 2,
    ],
  ];
  for (const [room, x, z] of roomCenters) {
    assert.equal(roomAtPoint(x, z), room);
    assert.equal(isOutsideEnvelope(x, z), false);
  }

  // Outside north, west, balcony (east), and entrance (south)
  assert.equal(isOutsideEnvelope(5, -0.5), true);
  assert.equal(isOutsideEnvelope(-0.5, 3), true);
  assert.equal(isOutsideEnvelope(10.5, 5), true);
  assert.equal(isOutsideEnvelope(2, 8.2), true);
  assert.equal(isOutsideEnvelope(5, 7.0), true);
  assert.equal(isOutsideEnvelope(8, 7.0), true);

  const expectedRooms: Record<
    string,
    { minX: number; minZ: number; maxX: number; maxZ: number; cutId: CutRoomId }
  > = {
    'room-study': {
      minX: PLAN.study.west,
      minZ: 0,
      maxX: PLAN.study.west + PLAN.study.width,
      maxZ: PLAN.study.south,
      cutId: 'study',
    },
    'room-bedroom': {
      minX: PLAN.bedroom.west,
      minZ: PLAN.transverseWall.south,
      maxX: PLAN.exterior.east,
      maxZ: PLAN.exterior.bedroomSouth,
      cutId: 'bedroom',
    },
    'room-main-bathroom': {
      minX: PLAN.mainBathroom.west,
      minZ: PLAN.mainBathroom.north,
      maxX: PLAN.mainBathroom.west + PLAN.mainBathroom.width,
      maxZ:
        PLAN.mainBathroom.north +
        PLAN.mainBathroom.bathDepth +
        PLAN.mainBathroom.vanityGap +
        PLAN.mainBathroom.vanityLength +
        PLAN.mainBathroom.installationDepth,
      cutId: 'bath',
    },
    'room-ensuite': {
      minX: PLAN.ensuite.west,
      minZ: PLAN.ensuite.north,
      maxX: PLAN.ensuite.west + PLAN.ensuite.toiletWidth + PLAN.ensuite.bathWidth,
      maxZ: PLAN.ensuite.south,
      cutId: 'ensuite',
    },
  };

  for (const room of model.measurements?.rooms ?? []) {
    const expected = expectedRooms[room.id];
    assert.ok(expected, `Unexpected measurement room ${room.id}`);
    const xs = room.region.outer.map(([x]) => x);
    const zs = room.region.outer.map(([, z]) => z);
    assert.ok(Math.abs(Math.min(...xs) - expected.minX) < 1e-6);
    assert.ok(Math.abs(Math.max(...xs) - expected.maxX) < 1e-6);
    assert.ok(Math.abs(Math.min(...zs) - expected.minZ) < 1e-6);
    assert.ok(Math.abs(Math.max(...zs) - expected.maxZ) < 1e-6);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    assert.equal(roomAtPoint(cx, cz), expected.cutId);
  }

  model.parts.forEach((part, index) => {
    if (part.group === 'walls' || part.group === 'windows' || part.group === 'doors') {
      assert.ok(
        wallCutIndex.partRuleIndex[index]! >= 0,
        `Expected ${part.group} part "${part.name}" to have a wall-cut rule`,
      );
    }
  });

  for (const index of partIndicesByMeasurementId('sofa')) {
    assert.equal(wallCutIndex.partRuleIndex[index], -1);
  }
  for (const index of partIndicesByMeasurementId('dining-table')) {
    assert.equal(wallCutIndex.partRuleIndex[index], -1);
  }
  assert.equal(wallCutIndex.partRuleIndex[partIndexByName('Kitchen base 1 dishwasher')], -1);
  assert.equal(wallCutIndex.partRuleIndex[partIndexByName('Bed frame')], -1);
});

test('the hall wardrobe stays full when the aim crosses the cabinet but not its wall', () => {
  const wall = partIndexByName('Kitchen and bedroom transverse wall');
  const wardrobe = partIndicesByMeasurementId('hall-wardrobe');
  for (const z of [4.2, 4.06, 3.92, 3.5, 3.16]) {
    const cut = evaluateAutoWallCut(wallCutIndex, {
      camDir: [-0.36, 0.933],
      aim: [5.12, z],
      zoom: 1.5,
    });
    assert.equal(cut.isPartCut(wall), z === 3.16);
    for (const i of wardrobe)
      assert.equal(cut.isPartCut(i), cut.isPartCut(wall), model.parts[i]!.name);
  }
});

test('built-ins share the cut and motion of the wall behind their back panels', () => {
  for (const [wall, ids] of [
    ['Kitchen and bedroom transverse wall', ['hall-wardrobe']],
    ['Hall storage east cheek', ['hall-shallow']],
    ['Study partition with door lower', ['kitchen-return', 'fridge']],
    ['Bathroom 1 south wall', ['cloak-north']],
    ['Cloakroom north storage partition', ['cloak-clothes']],
    ['West exterior', ['cloak-west']],
    ['Entrance door wall left', ['cloak-south']],
    ['Utility south nib', ['laundry-cabinet', 'dryer', 'washing-machine']],
  ] as const) {
    const host = wallCutIndex.partRuleIndex[partIndexByName(wall)]!;
    assert.ok(host >= 0, wall);
    for (const id of ids) {
      for (const i of partIndicesByMeasurementId(id)) {
        assert.equal(wallCutIndex.partRuleIndex[i], host, id);
      }
    }
  }
});

test('360-degree rotation around living drops front walls and keeps opposite walls standing', () => {
  const westWall = partIndexByName('West exterior');
  const bathNorthWall = partIndexByName('Bathroom 1 north wall');
  const transverseWall = partIndexByName('Kitchen and bedroom transverse wall');
  const northWall0 = partIndexByName('North exterior 0');
  const eastStudyWall = partIndexByName('East study wall upper');
  const studyPartition = partIndexByName('Study partition with door lower');

  const isIdCut = (state: ReturnType<typeof evaluateAutoWallCut>, id: string) => {
    const indices = partIndicesByMeasurementId(id);
    return state.isPartCut(indices[0]!);
  };

  // South default (-0.2)
  const south = evaluateAutoWallCut(wallCutIndex, southLiving);
  assert.equal(south.focusRoom, 'living');
  assert.equal(south.isPartCut(westWall), true);
  assert.equal(south.isPartCut(bathNorthWall), true);
  assert.equal(south.isPartCut(transverseWall), true);
  assert.equal(south.isPartCut(northWall0), false);
  assert.equal(south.isPartCut(eastStudyWall), false);
  assert.equal(south.isPartCut(studyPartition), false);

  // North (Math.PI, looking South into kitchen)
  const north = evaluateAutoWallCut(wallCutIndex, poseForAngle(Math.PI, [5.0, 1.5]));
  assert.equal(north.focusRoom, 'living');
  assert.equal(north.isPartCut(northWall0), true);
  assert.equal(north.isPartCut(transverseWall), false);
  assert.equal(north.isPartCut(bathNorthWall), false);
  assert.equal(isIdCut(north, 'kitchen-upper-1'), false);
  assert.equal(isIdCut(north, 'kitchen-backsplash-main'), false);
  assert.equal(isIdCut(north, 'kitchen-light'), false);
  assert.equal(isIdCut(north, 'projector-screen'), false);
  assert.equal(isIdCut(north, 'lounge-shade'), true);
  assert.equal(isIdCut(north, 'dining-shelf'), true);

  // West (-Math.PI / 2, looking East)
  const west = evaluateAutoWallCut(wallCutIndex, poseForAngle(-Math.PI / 2, [5.0, 1.5]));
  assert.equal(west.focusRoom, 'living');
  assert.equal(west.isPartCut(westWall), true);
  assert.equal(isIdCut(west, 'ac'), true);
  assert.equal(isIdCut(west, 'living-garden'), true);
  assert.equal(west.isPartCut(studyPartition), false);
  assert.equal(isIdCut(west, 'fridge'), false);
  assert.equal(isIdCut(west, 'kitchen-return'), false);

  // North-West (3 * Math.PI / 4, looking South-East)
  const northWest = evaluateAutoWallCut(wallCutIndex, poseForAngle((3 * Math.PI) / 4, [5.0, 1.5]));
  assert.equal(northWest.focusRoom, 'living');
  assert.equal(northWest.isPartCut(northWall0), true);
  // The diagonal sight line clears the study partition above its top.
  assert.equal(northWest.isPartCut(studyPartition), false);
  assert.equal(northWest.isPartCut(eastStudyWall), true);
  assert.equal(northWest.isPartCut(westWall), false);
  assert.equal(northWest.isPartCut(transverseWall), false);

  // East (Math.PI / 2, looking West)
  const east = evaluateAutoWallCut(wallCutIndex, poseForAngle(Math.PI / 2, [5.0, 1.5]));
  assert.equal(east.focusRoom, 'living');
  assert.equal(east.isPartCut(eastStudyWall), true);
  assert.equal(east.isPartCut(studyPartition), true);
  assert.equal(isIdCut(east, 'fridge'), true);
  assert.equal(isIdCut(east, 'kitchen-return'), true);
  assert.equal(east.isPartCut(westWall), false);
  assert.equal(isIdCut(east, 'ac'), false);
  assert.equal(isIdCut(east, 'living-garden'), false);
});

test('ApartmentScene applies clippingPlanes, cutCaps, attached visibility and lights for autoCut', async (t) => {
  const meshes: ApartmentMesh[] = [];
  const caps: THREE.Mesh[] = [];
  const southCut = evaluateAutoWallCut(wallCutIndex, southLiving);
  const northCut = evaluateAutoWallCut(wallCutIndex, poseForAngle(Math.PI, [5.0, 1.5]));
  const westCut = evaluateAutoWallCut(wallCutIndex, poseForAngle(-Math.PI / 2, [5.0, 1.5]));
  const eastCut = evaluateAutoWallCut(wallCutIndex, poseForAngle(Math.PI / 2, [5.0, 1.5]));

  const renderScene = (
    autoCut: ReturnType<typeof evaluateAutoWallCut>,
    lighting?: 'day' | 'evening' | 'cinema',
  ) =>
    React.createElement(ApartmentScene, {
      model,
      options: { ...DEFAULT_VIEWER_OPTIONS, mode: 'auto', lighting },
      autoCut,
      meshes,
      caps,
    });

  const renderer = await ReactThreeTestRenderer.create(renderScene(southCut));
  t.after(() => renderer.unmount());

  const meshByName = (name: string) => meshes[partIndexByName(name)]!;
  const meshesById = (id: string) => partIndicesByMeasurementId(id).map((i) => meshes[i]!);
  const kitchenPointLights = () =>
    renderer.scene.findAll(
      (node) =>
        node.instance instanceof THREE.PointLight &&
        String(node.props.name ?? '').startsWith('kitchen-light-'),
    );

  // Check South default (-0.2): West exterior and transverse wall cut; North exterior 0 stands
  const assertWallClipped = (name: string, cut: boolean) => {
    const idx = partIndexByName(name);
    const mesh = meshes[idx]!;
    if (cut) {
      assert.equal(mesh.material.clippingPlanes?.[0]?.constant, AUTO_CUT_HEIGHT);
      assert.ok(caps[idx], `Expected cutCap for ${name}`);
      assert.equal(caps[idx]!.position.y, AUTO_CUT_HEIGHT - 0.002);
    } else {
      assert.equal(mesh.material.clippingPlanes?.length, 1);
      assert.equal(mesh.material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
      assert.equal(caps[idx], undefined);
    }
  };

  assertWallClipped('West exterior', true);
  assertWallClipped('Kitchen and bedroom transverse wall', true);
  assertWallClipped('North exterior 0', false);

  // Attached items wholly above 0.3 follow their host rule in South pose
  for (const id of [
    'kitchen-upper-1',
    'kitchen-backsplash-main',
    'kitchen-light',
    'projector-screen',
    'ac',
    'living-garden',
  ]) {
    assert.ok(
      meshesById(id).every((m) => m.visible === false),
      `Expected ${id} to be hidden when its host wall is cut (South)`,
    );
  }
  for (const id of ['lounge-shade', 'dining-shelf']) {
    assert.ok(
      meshesById(id).every((m) => m.visible === true),
      `Expected ${id} to be visible when North wall stands (South)`,
    );
  }
  assert.equal(meshByName('North window 1 glazing').visible, true);
  assert.ok(meshesById('sconce').every((m) => m.visible === true));
  for (const m of meshesById('door-living-left')) {
    const bottom = m.userData.pos[1] - m.userData.size[1] / 2;
    const top = m.userData.pos[1] + m.userData.size[1] / 2;
    if (bottom >= AUTO_CUT_HEIGHT - 1e-7) assert.equal(m.visible, false);
    else if (top > AUTO_CUT_HEIGHT + 1e-7)
      assert.equal(m.material.clippingPlanes?.[0]?.constant, AUTO_CUT_HEIGHT);
    else {
      assert.equal(m.visible, true);
      assert.equal(m.material.clippingPlanes?.length, 1);
      assert.equal(m.material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
    }
  }
  assert.equal(kitchenPointLights().length, 0);

  // Floor furniture stays visible and unclipped
  for (const name of [
    'Sofa seat 1',
    'Dining tabletop D900',
    'Kitchen base 1 dishwasher',
    'Bed frame',
  ]) {
    const m = meshByName(name);
    assert.equal(m.visible, true);
    assert.equal(m.material.clippingPlanes?.length, 1);
    assert.equal(m.material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
  }

  // Switch to North (Math.PI): North wall drops, South-facing kitchen/bathroom walls stand
  await renderer.update(renderScene(northCut));
  assertWallClipped('North exterior 0', true);
  assertWallClipped('Kitchen and bedroom transverse wall', false);
  assertWallClipped('Bathroom 1 north wall', false);
  // At a grazing angle the west facade no longer blocks the view.
  assertWallClipped('West exterior', false);

  for (const id of ['kitchen-upper-1', 'kitchen-backsplash-main', 'kitchen-light']) {
    assert.ok(
      meshesById(id).every((m) => m.visible === true),
      `Expected ${id} to be visible when its host wall stands (North)`,
    );
  }
  for (const id of ['ac', 'living-garden']) assert.ok(meshesById(id).every((m) => m.visible));
  for (const id of ['lounge-shade', 'dining-shelf']) {
    assert.ok(
      meshesById(id).every((m) => m.visible === false),
      `Expected ${id} to be hidden when its host wall drops (North)`,
    );
  }
  assert.equal(meshByName('North window 1 glazing').visible, false);
  for (const m of meshesById('door-living-left')) {
    assert.equal(m.visible, true);
    assert.equal(m.material.clippingPlanes?.length, 1);
    assert.equal(m.material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
  }
  assert.equal(kitchenPointLights().length, 0);

  // With cinema lighting enabled, projector-screen mirrors its host wall (Bathroom 1 north wall)
  await renderer.update(renderScene(northCut, 'cinema'));
  assert.ok(meshesById('projector-screen').every((m) => m.visible === true));
  await renderer.update(renderScene(southCut, 'cinema'));
  assert.ok(meshesById('projector-screen').every((m) => m.visible === false));
  await renderer.update(renderScene(northCut));

  // Floor furniture stays visible and unclipped in North pose too
  for (const name of [
    'Sofa seat 1',
    'Dining tabletop D900',
    'Kitchen base 1 dishwasher',
    'Bed frame',
  ]) {
    const m = meshByName(name);
    assert.equal(m.visible, true);
    assert.equal(m.material.clippingPlanes?.length, 1);
    assert.equal(m.material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
  }

  // Verify sconce hides when looking from West (-Math.PI / 2) and West wall/attachments stand from East (Math.PI / 2)
  await renderer.update(renderScene(westCut));
  assert.ok(meshesById('sconce').every((m) => m.visible === false));
  await renderer.update(renderScene(eastCut));
  assertWallClipped('West exterior', false);
  assert.ok(meshesById('ac').every((m) => m.visible === true));
  assert.ok(meshesById('living-garden').every((m) => m.visible === true));
});

test('autoCutControllerRef.applyAutoCut imperatively flips clipping, caps, visibility, shadows and instance batches', async (t) => {
  const meshes: ApartmentMesh[] = [];
  const caps: THREE.Mesh[] = [];
  const autoCutControllerRef: { current: SceneAutoCutController | null } = { current: null };
  const southCut = evaluateAutoWallCut(wallCutIndex, southLiving);
  const northCut = evaluateAutoWallCut(wallCutIndex, poseForAngle(Math.PI, [5.0, 1.5]));

  const renderer = await ReactThreeTestRenderer.create(
    React.createElement(ApartmentScene, {
      model,
      options: { ...DEFAULT_VIEWER_OPTIONS, mode: 'auto' },
      autoCut: southCut,
      autoCutControllerRef,
      meshes,
      caps,
    }),
  );
  t.after(() => renderer.unmount());

  assert.ok(autoCutControllerRef.current);

  const northIdx = partIndexByName('North exterior 0');
  const transverseIdx = partIndexByName('Kitchen and bedroom transverse wall');
  const cutCapsGroup = renderer.scene.findByProps({ name: 'cutCaps' }).instance as THREE.Group;
  const capMeshByIndex = (idx: number) =>
    cutCapsGroup.children.find((node) => node.userData.sourceIndex === idx) as
      THREE.Mesh | undefined;
  const meshesById = (id: string) => partIndicesByMeasurementId(id).map((i) => meshes[i]!);
  const instancesGroup = renderer.scene.findByProps({ name: 'opaque-instances' })
    .instance as THREE.Group;
  const sunlight = renderer.scene.findByProps({ name: 'sunlight' })
    .instance as THREE.DirectionalLight;

  const assertSouthState = () => {
    assert.equal(meshes[northIdx]!.material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
    assert.equal(caps[northIdx], undefined);
    assert.equal(capMeshByIndex(northIdx)?.visible, false);

    assert.equal(meshes[transverseIdx]!.material.clippingPlanes?.[0]?.constant, AUTO_CUT_HEIGHT);
    assert.equal(caps[transverseIdx], capMeshByIndex(transverseIdx));
    assert.equal(capMeshByIndex(transverseIdx)?.visible, true);

    for (const id of ['kitchen-upper-1', 'kitchen-backsplash-main', 'kitchen-light']) {
      assert.ok(meshesById(id).every((m) => m.visible === false));
    }
    for (const m of meshesById('door-living-left')) {
      const bottom = m.userData.pos[1] - m.userData.size[1] / 2;
      const top = m.userData.pos[1] + m.userData.size[1] / 2;
      if (bottom >= AUTO_CUT_HEIGHT - 1e-7) assert.equal(m.visible, false);
      else if (top > AUTO_CUT_HEIGHT + 1e-7)
        assert.equal(m.material.clippingPlanes?.[0]?.constant, AUTO_CUT_HEIGHT);
      else assert.equal(m.material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
    }
    assert.equal(meshes[partIndexByName('North window 1 glazing')]!.visible, true);
    for (const id of ['lounge-shade', 'dining-shelf']) {
      assert.ok(meshesById(id).every((m) => m.visible === true));
    }
  };

  assertSouthState();

  const initialBatches = instancesGroup.children.slice() as THREE.InstancedMesh[];
  assert.ok(initialBatches.length > 0);
  let disposedInitial = 0;
  for (const batch of initialBatches) batch.addEventListener('dispose', () => disposedInitial++);
  sunlight.shadow.needsUpdate = false;

  // Imperatively switch southCut -> northCut without renderer.update(...)
  autoCutControllerRef.current!.applyAutoCut(northCut);

  assert.equal(sunlight.shadow.needsUpdate, true);
  assert.equal(disposedInitial, initialBatches.length);

  const northBatches = instancesGroup.children.slice() as THREE.InstancedMesh[];
  assert.ok(northBatches.length > 0);
  assert.ok(initialBatches.every((batch) => !northBatches.includes(batch)));
  const northProxies = [...meshes, ...caps].filter((m) => m?.layers.isEnabled(PICK_LAYER));
  assert.equal(
    northBatches.reduce((sum, b) => sum + b.count, 0),
    northProxies.length,
  );

  assert.equal(meshes[northIdx]!.material.clippingPlanes?.[0]?.constant, AUTO_CUT_HEIGHT);
  assert.equal(caps[northIdx], capMeshByIndex(northIdx));
  assert.equal(capMeshByIndex(northIdx)?.visible, true);

  assert.equal(meshes[transverseIdx]!.material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
  assert.equal(caps[transverseIdx], undefined);
  assert.equal(capMeshByIndex(transverseIdx)?.visible, false);

  for (const id of ['kitchen-upper-1', 'kitchen-backsplash-main', 'kitchen-light']) {
    assert.ok(meshesById(id).every((m) => m.visible === true));
  }
  for (const m of meshesById('door-living-left')) {
    assert.equal(m.visible, true);
    assert.equal(m.material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
  }
  assert.equal(meshes[partIndexByName('North window 1 glazing')]!.visible, false);
  for (const id of ['lounge-shade', 'dining-shelf']) {
    assert.ok(meshesById(id).every((m) => m.visible === false));
  }

  // Imperatively switch northCut -> southCut without renderer.update(...)
  let disposedNorth = 0;
  for (const batch of northBatches) batch.addEventListener('dispose', () => disposedNorth++);
  sunlight.shadow.needsUpdate = false;

  autoCutControllerRef.current!.applyAutoCut(southCut);

  assert.equal(sunlight.shadow.needsUpdate, true);
  assert.equal(disposedNorth, northBatches.length);

  const restoredBatches = instancesGroup.children.slice() as THREE.InstancedMesh[];
  assert.ok(restoredBatches.length > 0);
  assert.ok(northBatches.every((batch) => !restoredBatches.includes(batch)));
  const southProxies = [...meshes, ...caps].filter((m) => m?.layers.isEnabled(PICK_LAYER));
  assert.equal(
    restoredBatches.reduce((sum, b) => sum + b.count, 0),
    southProxies.length,
  );
  assertSouthState();
});

test('angular and spatial hysteresis plus zoom-aware room focus transitions', () => {
  // Grazing angles do not toggle wall visibility.
  const prevCutWest = evaluateAutoWallCut(wallCutIndex, poseForAngle(0, [5.0, 1.5]));
  const perturbedCut = evaluateAutoWallCut(
    wallCutIndex,
    { camDir: [0.05, Math.sqrt(1 - 0.05 * 0.05)], aim: [5.0, 1.5], zoom: 1 },
    prevCutWest,
  );
  assert.equal(perturbedCut, prevCutWest);

  const prevStandingStudy = evaluateAutoWallCut(wallCutIndex, {
    camDir: [-0.1, Math.sqrt(1 - 0.01)],
    aim: [5.0, 1.5],
    zoom: 1,
  });
  const perturbedStanding = evaluateAutoWallCut(
    wallCutIndex,
    { camDir: [-0.05, Math.sqrt(1 - 0.05 * 0.05)], aim: [5.0, 1.5], zoom: 1 },
    prevStandingStudy,
  );
  assert.equal(perturbedStanding, prevStandingStudy);

  // Spatial jitter <= 0.12 m across a room border keeps focusRoom
  const inBath = evaluateAutoWallCut(wallCutIndex, poseForAngle(0, [1.0, 3.5], 1.5));
  assert.equal(inBath.focusRoom, 'bath');
  // Bath north bound is 3.271; z = 3.16 is inside 'living' at distance 0.111 <= 0.12
  const jitterAcross = evaluateAutoWallCut(wallCutIndex, poseForAngle(0, [1.0, 3.16], 1.5), inBath);
  assert.equal(jitterAcross.focusRoom, 'bath');
  // Moving > 0.12 m away transitions to 'living'
  const outsideHysteresis = evaluateAutoWallCut(
    wallCutIndex,
    poseForAngle(0, [1.0, 3.0], 1.5),
    inBath,
  );
  assert.equal(outsideHysteresis.focusRoom, 'living');

  // The label may change with zoom, but a wardrobe behind the target stays visible.
  const hallWardrobeIdx = partIndicesByMeasurementId('hall-wardrobe')[0]!;
  const hallOverview = evaluateAutoWallCut(wallCutIndex, {
    camDir: [0, 1],
    aim: [4.5, 4.2],
    zoom: 1,
  });
  assert.equal(hallOverview.focusRoom, 'living');
  assert.equal(hallOverview.isPartCut(hallWardrobeIdx), false);

  const hallZoomed = evaluateAutoWallCut(wallCutIndex, {
    camDir: [0, 1],
    aim: [4.5, 4.2],
    zoom: 1.5,
  });
  assert.deepEqual(hallOverview.ruleCut, hallZoomed.ruleCut);
  assert.equal(hallZoomed.focusRoom, 'hall');
  assert.equal(CUT_ROOM_LABELS[hallZoomed.focusRoom], 'Холл');
  assert.equal(hallZoomed.isPartCut(hallWardrobeIdx), false);

  // Focusing each remaining room keeps CUT_ROOM_LABELS accurate and drops blocking front walls
  const roomChecks: {
    room: CutRoomId;
    label: string;
    aim: readonly [number, number];
    camDir: readonly [number, number];
    frontWall: string;
    backWall: string;
  }[] = [
    {
      room: 'bedroom',
      label: 'Спальня',
      aim: [8.4, 5.0],
      camDir: [0, 1],
      frontWall: 'South bedroom exterior',
      backWall: 'Kitchen and bedroom transverse wall',
    },
    {
      room: 'study',
      label: 'Кабинет',
      aim: [8.4, 1.6],
      camDir: [0, 1],
      frontWall: 'Kitchen and bedroom transverse wall',
      backWall: 'North exterior east end',
    },
    {
      room: 'bath',
      label: 'Большой санузел',
      aim: [0.9, 4.5],
      camDir: [0, 1],
      frontWall: 'Bathroom 1 south wall',
      backWall: 'Bathroom 1 north wall',
    },
    {
      room: 'cloak',
      label: 'Гардеробная',
      aim: [0.9, 6.8],
      camDir: [0, 1],
      frontWall: 'Entrance door wall left',
      backWall: 'Bathroom 1 south wall',
    },
    {
      room: 'ensuite',
      label: 'Малый санузел',
      aim: [5.8, 5.8],
      camDir: [0, 1],
      frontWall: 'South utility exterior',
      backWall: 'Ensuite north wall right',
    },
  ];
  for (const check of roomChecks) {
    const state = evaluateAutoWallCut(wallCutIndex, {
      camDir: check.camDir,
      aim: check.aim,
      zoom: 1.5,
    });
    assert.equal(state.focusRoom, check.room);
    assert.equal(CUT_ROOM_LABELS[state.focusRoom], check.label);
    assert.equal(
      state.isPartCut(partIndexByName(check.frontWall)),
      true,
      `Expected ${check.frontWall} to drop when focusing ${check.room}`,
    );
    assert.equal(
      state.isPartCut(partIndexByName(check.backWall)),
      false,
      `Expected ${check.backWall} to stand when focusing ${check.room}`,
    );
  }
});

test('pickMeasurementSurface respects standing walls, cut walls and cutCap snapping in auto mode', () => {
  const part = model.parts[partIndexByName('West exterior')]!;
  const wallGeometry = new THREE.BoxGeometry(1, 1, 1);
  const standingMaterial = new THREE.MeshStandardMaterial({ clippingPlanes: [] });
  const standingMesh = new THREE.Mesh(wallGeometry, standingMaterial);
  standingMesh.position.set(0, 1.35, 0);
  standingMesh.scale.set(1, 2.7, 0.25);

  const highCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  highCamera.position.set(0, 2.0, 5);
  highCamera.lookAt(0, 2.0, 0);
  highCamera.updateMatrixWorld();

  const standingHit = pickMeasurementSurface(
    highCamera,
    new THREE.Vector2(0, 0),
    [{ mesh: standingMesh, part }],
    'auto',
  );
  assert.ok(standingHit);
  assert.ok(standingHit.point.y > 1.5);

  const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), AUTO_CUT_HEIGHT);
  const cutMaterial = new THREE.MeshStandardMaterial({ clippingPlanes: [cutPlane] });
  const cutMesh = new THREE.Mesh(wallGeometry, cutMaterial);
  cutMesh.position.set(0, 1.35, 0);
  cutMesh.scale.set(1, 2.7, 0.25);

  // Hit above 0.30 m on a cut wall is discarded
  const discardedHit = pickMeasurementSurface(
    highCamera,
    new THREE.Vector2(0, 0),
    [{ mesh: cutMesh, part }],
    'auto',
  );
  assert.equal(discardedHit, null);

  // Cut cap hit snaps to userData.cutHeight = 0.3
  const capMaterial = new THREE.MeshStandardMaterial();
  const capMesh = new THREE.Mesh(wallGeometry, capMaterial);
  capMesh.position.set(0, AUTO_CUT_HEIGHT - 0.002, 0);
  capMesh.scale.set(1, 0.008, 0.25);
  capMesh.userData = { group: part.group, sourceIndex: 0, cutHeight: AUTO_CUT_HEIGHT };

  const topCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  topCamera.position.set(0, 3, 0);
  topCamera.up.set(0, 0, -1);
  topCamera.lookAt(0, 0, 0);
  topCamera.updateMatrixWorld();

  const capHit = pickMeasurementSurface(
    topCamera,
    new THREE.Vector2(0, 0),
    [
      { mesh: cutMesh, part },
      { mesh: capMesh, part, cutCap: true },
    ],
    'auto',
  );
  assert.ok(capHit);
  assert.equal(capHit.cutCap, true);
  assert.equal(capHit.point.y, AUTO_CUT_HEIGHT);

  wallGeometry.dispose();
  standingMaterial.dispose();
  cutMaterial.dispose();
  capMaterial.dispose();
});

test('ObjectHighlight clears selection highlight when imperative auto-cut hides the selected cabinet', async (t) => {
  const meshes: ApartmentMesh[] = [];
  const caps: THREE.Mesh[] = [];
  const autoCutControllerRef: { current: SceneAutoCutController | null } = { current: null };
  const northCut = evaluateAutoWallCut(wallCutIndex, {
    camDir: [0, -1],
    aim: [4.8, 1.5],
    zoom: 1,
    selectedObjectId: 'kitchen-upper-1',
  });
  const southCut = evaluateAutoWallCut(wallCutIndex, {
    camDir: [0, 1],
    aim: [4.8, 1.5],
    zoom: 1,
  });

  const options = {
    ...DEFAULT_VIEWER_OPTIONS,
    mode: 'auto' as const,
    editor: {
      active: true,
      selected: 'kitchen-upper-1',
      hidden: [] as string[],
      colors: {} as Record<string, string>,
    },
  };

  const renderer = await ReactThreeTestRenderer.create(
    React.createElement(
      ApartmentScene,
      { model, options, autoCut: northCut, autoCutControllerRef, meshes, caps },
      React.createElement(ObjectHighlight, {
        meshes,
        caps,
        options,
        hovered: () => null,
      }),
    ),
  );
  t.after(() => renderer.unmount());

  await renderer.advanceFrames(2, 0.016);
  const highlights = renderer.scene.findByProps({ name: 'editor-highlights' })
    .instance as THREE.Group;
  const selectionGroup = () =>
    highlights.children.find((child) => child.name === 'editor-selection') as THREE.Group;
  assert.ok(selectionGroup(), 'Expected editor-selection group on editor-highlights');
  assert.ok(selectionGroup().children.length > 0, 'Expected visible highlight on North pose');

  assert.ok(autoCutControllerRef.current);
  autoCutControllerRef.current.applyAutoCut(southCut);
  await renderer.advanceFrames(2, 0.016);
  assert.equal(
    selectionGroup().children.length,
    0,
    'Expected highlight to clear once auto-cut hides kitchen-upper-1',
  );

  autoCutControllerRef.current.applyAutoCut(northCut);
  await renderer.advanceFrames(2, 0.016);
  assert.ok(
    selectionGroup().children.length > 0,
    'Expected highlight to return when kitchen-upper-1 becomes visible again',
  );
});

test('camera.fit evaluates auto-cut once per pose instead of per mesh', async (t) => {
  const meshes: ApartmentMesh[] = [];
  const renderer = await ReactThreeTestRenderer.create(
    React.createElement(ApartmentScene, {
      model,
      options: { ...DEFAULT_VIEWER_OPTIONS, mode: 'auto' },
      meshes,
    }),
  );
  t.after(() => renderer.unmount());

  let poseCalls = 0;
  let lookupCalls = 0;
  const controller = createCameraController(
    {
      clientWidth: 1200,
      clientHeight: 700,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 700 }),
    },
    meshes,
    () => {},
    undefined,
    undefined,
    undefined,
    {
      cutAtPose(pose) {
        poseCalls += 1;
        const evaluated = evaluateAutoWallCut(wallCutIndex, pose);
        return (index) => {
          lookupCalls += 1;
          return evaluated.isPartCut(index) ? AUTO_CUT_HEIGHT : undefined;
        };
      },
    },
  );

  controller.fit();
  assert.equal(poseCalls, 1);
  assert.equal(lookupCalls, meshes.length);
});

test('crossing a room boundary or zooming without a pan does not re-cut the apartment', () => {
  const before = evaluateAutoWallCut(wallCutIndex, poseForAngle(0, [4.5, 3.15], 1.6));
  const after = evaluateAutoWallCut(wallCutIndex, poseForAngle(0, [4.5, 3.4], 1.6), before);
  assert.equal(before.focusRoom, 'living');
  assert.equal(after.focusRoom, 'hall');
  assert.equal(before.key, after.key);
  assert.equal(after.ruleCut, before.ruleCut);
  const zoomed = evaluateAutoWallCut(wallCutIndex, poseForAngle(0, [4.5, 3.4], 1.1), after);
  assert.equal(zoomed.focusRoom, 'living');
  assert.equal(after.key, zoomed.key);
  const wall = partIndexByName('Kitchen and bedroom transverse wall');
  assert.equal(before.isPartCut(wall), true);
  const cleared = evaluateAutoWallCut(wallCutIndex, poseForAngle(0, [4.5, 3.77], 1.6), after);
  assert.equal(cleared.isPartCut(wall), false);
  assert.equal(cleared.isPartCut(partIndexByName('Bathroom 1 north wall')), false);
});

test('sight line clears an interior partition at high elevation and protects a framed cabinet', () => {
  const wall = partIndexByName('Kitchen and bedroom transverse wall');
  const low = evaluateAutoWallCut(wallCutIndex, {
    ...poseForAngle(0, [4.5, 1.35]),
    elevation: 0.55,
  });
  const high = evaluateAutoWallCut(
    wallCutIndex,
    { ...poseForAngle(0, [4.5, 1.35]), elevation: 1.43 },
    low,
  );
  assert.equal(low.isPartCut(wall), true);
  assert.equal(high.isPartCut(wall), false);
  const pose = { ...poseForAngle(Math.PI, [3.69, 5.39], 4), elevation: 0.62 };
  const behind = evaluateAutoWallCut(wallCutIndex, pose);
  const framed = evaluateAutoWallCut(
    wallCutIndex,
    { ...pose, selectedObjectId: 'kitchen-upper-1' },
    behind,
  );
  assert.equal(behind.isPartCut(wall), true);
  assert.equal(framed.isPartCut(wall), false);
  assert.equal(framed.ruleCut.filter((value, i) => value !== behind.ruleCut[i]).length, 1);
  for (const i of partIndicesByMeasurementId('kitchen-upper-1'))
    assert.equal(framed.isPartCut(i), false);
});

test('auto cut reverses from the current height, keeps caps aligned and settles without rebuilding on every frame', async (t) => {
  const meshes: ApartmentMesh[] = [],
    caps: THREE.Mesh[] = [];
  const ref: { current: SceneAutoCutController | null } = { current: null };
  const west = partIndexByName('West exterior');
  const lining = partIndicesByMeasurementId('main-west').find((i) => model.parts[i]!.pos[1] > 1.2)!;
  const standing = evaluateAutoWallCut(wallCutIndex, poseForAngle(Math.PI / 2));
  const cut = evaluateAutoWallCut(wallCutIndex, poseForAngle(-Math.PI / 2));
  const renderer = await ReactThreeTestRenderer.create(
    React.createElement(ApartmentScene, {
      model,
      options: { ...DEFAULT_VIEWER_OPTIONS, mode: 'auto' },
      meshes,
      caps,
      autoCut: standing,
      autoCutControllerRef: ref,
    }),
  );
  t.after(() => renderer.unmount());
  const group = renderer.scene.findByProps({ name: 'opaque-instances' }).instance;
  const apply = ref.current!.applyAutoCut;
  assert.equal(apply(cut, 100), true);
  const first = group.children[0]!;
  assert.equal(apply(cut, 220), true);
  assert.ok(group.children[0] === first);
  const height = () => meshes[west]!.material.clippingPlanes![0]!.constant;
  assert.ok(Math.abs(height() - 1.5) < 1e-6);
  assert.equal(
    meshes[lining]!.material.clippingPlanes![0],
    meshes[west]!.material.clippingPlanes![0],
  );
  assert.ok(Math.abs(caps[west]!.position.y - (height() - 0.002)) < 1e-6);
  assert.equal(caps[west]!.userData.cutHeight, height());
  const midway = height();
  assert.equal(apply(standing, 220), true);
  assert.equal(height(), midway);
  assert.equal(apply(standing, 340), true);
  assert.ok(height() > midway && height() < 2.7);
  assert.equal(apply(standing, 460), false);
  assert.equal(height(), UNCLIPPED_CUT_HEIGHT);
  assert.equal(caps[west], undefined);
  assert.equal(apply(cut, 500), true);
  assert.equal(apply(cut), false);
  assert.equal(height(), AUTO_CUT_HEIGHT);
  assert.equal(caps[west]!.userData.cutHeight, AUTO_CUT_HEIGHT);
});

test('low walls keep furniture whole and the manual cut independent', async (t) => {
  const meshes: ApartmentMesh[] = [],
    caps: THREE.Mesh[] = [];
  const scene = (mode: 'low' | 'cut' | 'auto') =>
    React.createElement(ApartmentScene, {
      model,
      meshes,
      caps,
      options: { ...DEFAULT_VIEWER_OPTIONS, mode, cutHeight: 0.95 },
    });
  const renderer = await ReactThreeTestRenderer.create(scene('low'));
  t.after(() => renderer.unmount());
  const wall = partIndexByName('West exterior');
  const clip = (i: number) => meshes[i]!.material.clippingPlanes?.[0]?.constant;
  assert.equal(clip(wall), 0.3);
  assert.equal(caps[wall]!.userData.cutHeight, 0.3);
  for (const id of ['fridge', 'hall-wardrobe', 'kitchen-upper-1', 'study-desk', 'main-vanity']) {
    for (const i of partIndicesByMeasurementId(id)) {
      assert.equal(meshes[i]!.visible, true, id);
      assert.equal(clip(i), UNCLIPPED_CUT_HEIGHT, id);
      assert.equal(caps[i], undefined);
    }
  }
  assert.equal(clip(partIndicesByMeasurementId('main-west')[0]!), 0.3);
  await renderer.update(scene('cut'));
  assert.equal(clip(wall), 0.95);
  assert.equal(meshes[partIndicesByMeasurementId('kitchen-upper-1')[0]!]!.visible, false);
  await renderer.update(scene('low'));
  assert.equal(clip(wall), 0.3);
  assert.equal(meshes[partIndicesByMeasurementId('kitchen-upper-1')[0]!]!.visible, true);
});

test('leaving an animated cut restores the full facade and its attachments', async (t) => {
  const meshes: ApartmentMesh[] = [],
    caps: THREE.Mesh[] = [];
  const ref: { current: SceneAutoCutController | null } = { current: null };
  const standing = evaluateAutoWallCut(wallCutIndex, poseForAngle(Math.PI / 2));
  const cut = evaluateAutoWallCut(wallCutIndex, poseForAngle(-Math.PI / 2));
  const scene = (mode: 'auto' | 'full' | 'low') =>
    React.createElement(ApartmentScene, {
      model,
      options: { ...DEFAULT_VIEWER_OPTIONS, mode },
      meshes,
      caps,
      autoCut: standing,
      autoCutControllerRef: ref,
    });
  const renderer = await ReactThreeTestRenderer.create(scene('auto'));
  t.after(() => renderer.unmount());
  const west = partIndexByName('West exterior'),
    mirror = partIndicesByMeasurementId('main-mirror')[0]!;
  const height = () => meshes[west]!.material.clippingPlanes![0]!.constant;
  ref.current!.applyAutoCut(cut, 10);
  ref.current!.applyAutoCut(cut, 155);
  assert.ok(height() > 0.3 && height() < 1.2);
  assert.equal(meshes[mirror]!.visible, false);
  await renderer.update(scene('full'));
  assert.equal(height(), UNCLIPPED_CUT_HEIGHT);
  assert.equal(meshes[mirror]!.visible, true);
  assert.equal(caps[west], undefined);
  await renderer.update(scene('auto'));
  ref.current!.applyAutoCut(cut);
  await renderer.update(scene('low'));
  assert.equal(height(), 0.3);
  assert.equal(meshes[mirror]!.visible, true);
});
