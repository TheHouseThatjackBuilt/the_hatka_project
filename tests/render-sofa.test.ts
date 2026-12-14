import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { extend } from '@react-three/fiber';
import * as THREE from 'three';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import { parseApartmentModel } from '../src/model/parse-model.ts';
import { PLAN } from '../src/modeling/plan.ts';
import { ApartmentScene } from '../src/viewer/ApartmentScene.tsx';
import { DEFAULT_VIEWER_OPTIONS } from '../src/viewer/options.ts';
import { pickMeasurementSurface, PICK_LAYER } from '../src/viewer/measurement-picking.ts';
import { contactShadowLayout } from '../src/viewer/ContactShadows.tsx';
import { regionsDistance, worldRegions } from '../src/model/measurement-math.ts';
import type { ApartmentMesh, ViewerOptions } from '../src/viewer/types.ts';
import { withSofa, upholstered } from '../src/viewer/sofa.ts';
import { SoftGeometry } from '../src/viewer/sofa-fabric.tsx';
import { withChairPose } from './chair-placement.ts';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
extend({
  Group: THREE.Group,
  Mesh: THREE.Mesh,
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  HemisphereLight: THREE.HemisphereLight,
  DirectionalLight: THREE.DirectionalLight,
  PointLight: THREE.PointLight,
});
const original = buildApartment();
const fabric = withSofa(original);
const sofa = fabric.parts.filter(upholstered);
test('viewer keeps the plan footprint and original apartment, with the same envelope at both detail levels', () => {
  assert.equal(parseApartmentModel(fabric), fabric);
  assert.equal(sofa.length, 13);
  assert.equal(sofa.filter((p) => p.profile === 'seat').length, 3);
  const target = fabric.measurements!.targets.find((t) => t.id === 'sofa')!;
  assert.ok(Math.abs(target.size[0] - PLAN.living.sofaWidth) < 1e-8);
  assert.ok(Math.abs(target.size[2] - PLAN.living.sofaDepth) < 1e-8);
  assert.match(target.heightSource, /приближение/);
  assert.ok(Math.abs(target.size[1] - 0.775) < 1e-8);
  assert.equal(target.footprint.length, 1);
  const legacy = { ...original, measurements: undefined };
  assert.equal(withSofa(legacy), legacy);
  assert.equal(original.parts.filter((p) => p.measurementId === 'sofa').length, 13);
  assert.equal(fabric.parts.length, original.parts.length);
  assert.deepEqual(original, buildApartment());
  assert.deepEqual(
    fabric.parts.filter((p) => p.measurementId !== 'sofa'),
    original.parts.filter((p) => p.measurementId !== 'sofa'),
  );
  for (const part of sofa)
    for (const overview of [true, false]) {
      const geometry = new SoftGeometry(part, overview);
      try {
        geometry.computeBoundingBox();
        for (const a of ['x', 'y', 'z'] as const) {
          assert.ok(Math.abs(geometry.boundingBox!.min[a] + 0.5) < 1e-6);
          assert.ok(Math.abs(geometry.boundingBox!.max[a] - 0.5) < 1e-6);
        }
        assert.ok(geometry.getAttribute('normal').array.every(Number.isFinite));
      } finally {
        geometry.dispose();
      }
    }
});

test('returning from a cut restores every mesh, surface hit and caster', async (t) => {
  const meshes: ApartmentMesh[] = [],
    caps: THREE.Mesh[] = [];
  const snapshot = (model: typeof fabric, cutHeight = 1.05, furnitureVisible = true) => {
    const options = {
      ...DEFAULT_VIEWER_OPTIONS,
      mode: 'cut' as const,
      cutHeight,
      furnitureVisible,
    };
    return React.createElement(ApartmentScene, {
      model: fabric,
      presentation: model,
      meshes,
      caps,
      options,
    });
  };
  const renderer = await ReactThreeTestRenderer.create(snapshot(fabric));
  t.after(() => renderer.unmount());
  const shown = () => meshes.filter((m) => m.userData.measurementId === 'sofa');
  const check = () => {
    assert.equal(shown().length, 13);
    for (const m of shown()) assert.ok(m.geometry instanceof SoftGeometry, m.name);
    assert.equal(
      contactShadowLayout(meshes)?.casters.filter((m) => m.userData.measurementId === 'sofa')
        .length,
      13,
    );
  };
  check();
  const floor = meshes.find((m) => m.userData.group === 'floor')!;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 8);
  camera.position.set(1, 3, 0.8);
  camera.up.set(0, 0, -1);
  camera.lookAt(1, 0, 0.8);
  camera.updateMatrixWorld();
  const pick = (height: number) =>
    pickMeasurementSurface(
      camera,
      new THREE.Vector2(),
      [
        ...shown().map((mesh) => ({ mesh, part: mesh.userData })),
        ...caps.flatMap((mesh, i) =>
          fabric.parts[i]?.measurementId === 'sofa'
            ? [{ mesh, part: fabric.parts[i]!, cutCap: true }]
            : [],
        ),
      ],
      'cut',
      undefined,
      height,
    );
  assert.equal(pick(1.05)?.part.measurementId, 'sofa');
  await renderer.update(snapshot(fabric, 0.3));
  assert.ok(shown().every((m) => m.geometry instanceof THREE.BoxGeometry));
  assert.equal(pick(0.3)?.cutCap, true);
  assert.equal(pick(0.3)?.point.y, 0.3);
  await renderer.update(snapshot(fabric, 2.7));
  check();
  await renderer.update(snapshot(fabric, 1.05, false));
  assert.equal(pick(1.05), null);
  assert.equal(contactShadowLayout(meshes), null);
  await renderer.update(snapshot(fabric));
  check();
  const turned = withChairPose(fabric, 'turned');
  await renderer.update(snapshot(turned, 0.65));
  const casters = contactShadowLayout(meshes)!.casters;
  const backIndex = turned.parts.findIndex(
    (p) => p.measurementId === 'dining-chair-south' && p.shape === 'box',
  );
  const back = turned.parts[backIndex]!;
  const mesh = meshes[backIndex]!;
  assert.ok(casters.includes(mesh));
  assert.deepEqual(mesh.position.toArray(), back.pos);
  assert.deepEqual(mesh.userData.pos, back.pos);
  assert.equal(mesh.rotation.y, back.rot);
  const cap = caps[backIndex]!;
  assert.equal(cap.position.x, back.pos[0]);
  assert.equal(cap.position.z, back.pos[2]);
  assert.equal(cap.rotation.y, back.rot);
  await renderer.update(snapshot(fabric));
  assert.deepEqual(meshes[backIndex]!.position.toArray(), fabric.parts[backIndex]!.pos);
  assert.equal(
    meshes.find((m) => m.userData.group === 'floor'),
    floor,
  );
  await renderer.update(
    React.createElement(ApartmentScene, {
      model: fabric,
      presentation: fabric,
      meshes,
      caps,
      options: DEFAULT_VIEWER_OPTIONS,
    }),
  );
  check();
});

test('chair distance to the table follows the world placement and returns to the base', () => {
  const distances = (['base', 'moved', 'turned', 'base'] as const).map((pose) => {
    const data = withChairPose(fabric, pose).measurements!;
    const regions = (id: string) => worldRegions(data.targets.find((t) => t.id === id)!);
    const gap = regionsDistance(regions('dining-chair-south'), regions('dining-table'));
    assert.ok(gap);
    return gap.status === 'separated' ? Math.round(gap.distance * 1000) : gap.status;
  });
  assert.deepEqual(distances, ['overlapping', 318, 313, 'overlapping']);
});

test('room lighting changes the displayed scene and restores the apartment without a second sofa', async (t) => {
  const meshes: ApartmentMesh[] = [];
  const view = (
    interior?: ViewerOptions['interior'],
    lighting?: ViewerOptions['lighting'],
    performanceProfile: ViewerOptions['performanceProfile'] = DEFAULT_VIEWER_OPTIONS.performanceProfile,
  ) =>
    React.createElement(ApartmentScene, {
      model: fabric,
      meshes,
      options: {
        ...DEFAULT_VIEWER_OPTIONS,
        mode: interior ? 'full' : 'cut',
        interior,
        lighting,
        performanceProfile,
      },
    });
  const renderer = await ReactThreeTestRenderer.create(view());
  t.after(() => renderer.unmount());
  const projection = () => meshes.find((mesh) => mesh.userData.mat === 'projection')!;
  const pointLights = () => renderer.scene.findAllByType('PointLight');
  const lightIntensity = (name: string) =>
    (renderer.scene.findByProps({ name }).instance as THREE.PointLight).intensity;
  const getWindow = () =>
    meshes.find((m) => m.name === 'North window 1 glazing')!.material.customProgramCacheKey();
  const ceiling = () => renderer.scene.findByProps({ name: 'ceiling' }).instance.visible;
  const ordinary = getWindow();
  assert.equal(ceiling(), false);
  assert.equal(projection().visible, false);
  assert.equal(pointLights().length, 0);
  await renderer.update(view('dining', 'evening', 'balanced'));
  assert.equal(pointLights().length, 0);
  await renderer.update(view('front', 'day', 'quality'));
  const day = getWindow();
  assert.notEqual(day, ordinary);
  assert.equal(ceiling(), true);
  assert.equal(pointLights().length, 8);
  assert.equal(lightIntensity('cook-track'), 0);
  assert.equal(lightIntensity('dining-pendants'), 0);
  assert.equal(lightIntensity('projection-glow'), 0);
  await renderer.update(view('dining', 'evening', 'quality'));
  assert.notEqual(getWindow(), day);
  assert.equal(pointLights().length, 8);
  assert.ok(lightIntensity('cook-track') > 0);
  assert.ok(lightIntensity('dining-pendants') > 0);
  assert.equal(lightIntensity('projection-glow'), 0);
  await renderer.update(view('screen', 'cinema', 'quality'));
  assert.equal(pointLights().length, 8);
  assert.equal(lightIntensity('cook-track'), 0);
  assert.ok(lightIntensity('projection-glow') > 0);
  assert.equal(projection().visible, true);
  await renderer.update(view());
  assert.equal(getWindow(), ordinary);
  assert.equal(ceiling(), false);
  assert.equal(pointLights().length, 0);
  assert.equal(projection().visible, false);
  assert.equal(meshes.filter((m) => m.userData.measurementId === 'sofa').length, 13);
});

test('instanced furniture retains individual surface IDs, visibility and shadow invalidation', async (t) => {
  const meshes: ApartmentMesh[] = [],
    caps: THREE.Mesh[] = [];
  const scene = (options: Partial<ViewerOptions> = {}) =>
    React.createElement(ApartmentScene, {
      model: fabric,
      meshes,
      caps,
      options: { ...DEFAULT_VIEWER_OPTIONS, ...options },
    });
  const renderer = await ReactThreeTestRenderer.create(scene());
  t.after(() => renderer.unmount());
  const group = renderer.scene.findByProps({ name: 'opaque-instances' }).instance as THREE.Group;
  const light = renderer.scene.findByProps({ name: 'sunlight' }).instance as THREE.DirectionalLight;
  assert.equal(light.shadow.autoUpdate, false);
  assert.equal(light.shadow.needsUpdate, true);
  const batches = group.children.slice() as THREE.InstancedMesh[];
  assert.ok(batches.length > 0);
  const proxies = [...meshes, ...caps].filter((m) => m?.layers.isEnabled(PICK_LAYER));
  assert.equal(
    batches.reduce((n, b) => n + b.count, 0),
    proxies.length,
  );
  assert.ok(proxies.length - batches.length > 300);
  assert.ok(proxies.every((m) => !m.layers.isEnabled(0)));
  assert.ok(
    meshes
      .filter((m) => m.material.transparent || upholstered(m.userData))
      .every((m) => m.layers.isEnabled(0)),
  );
  const chair = meshes.find(
    (m) => m.userData.measurementId === 'dining-chair-south' && m.userData.shape === 'sphere',
  )!;
  assert.ok(proxies.includes(chair));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 8);
  camera.position.copy(chair.position);
  camera.position.y += 2;
  camera.up.set(0, 0, -1);
  camera.lookAt(chair.position);
  camera.updateMatrixWorld();
  const ray = new THREE.Raycaster();
  const pick = () =>
    pickMeasurementSurface(
      camera,
      new THREE.Vector2(),
      [{ mesh: chair, part: chair.userData }],
      'cut',
      ray,
    );
  assert.equal(pick()?.part.measurementId, 'dining-chair-south');
  assert.equal(ray.layers.mask, 1);
  light.shadow.needsUpdate = false;
  await renderer.update(scene({ labelsVisible: false }));
  assert.equal(light.shadow.needsUpdate, false);
  assert.equal(group.children[0], batches[0]);
  let disposed = 0;
  for (const instance of batches) instance.addEventListener('dispose', () => disposed++);
  await renderer.update(scene({ furnitureVisible: false }));
  assert.equal(disposed, batches.length);
  assert.equal(light.shadow.needsUpdate, true);
  assert.equal(pick(), null);
  assert.equal(chair.layers.mask, 1);
  assert.ok(group.children.every((m) => !m.name.startsWith('instances/furniture/')));
  await renderer.update(scene({ mode: 'full', interior: 'front' }));
  assert.equal(renderer.scene.findByProps({ name: 'ceiling' }).instance.visible, true);
  assert.equal(pick()?.part.measurementId, 'dining-chair-south');
  const close = meshes.find((m) => m.userData.measurementId === 'sofa')!.geometry.index!.count;
  await renderer.update(scene());
  assert.equal(renderer.scene.findByProps({ name: 'ceiling' }).instance.visible, false);
  assert.ok(meshes.find((m) => m.userData.measurementId === 'sofa')!.geometry.index!.count < close);
});
