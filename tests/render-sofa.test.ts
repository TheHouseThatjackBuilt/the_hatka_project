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
import { pickMeasurementSurface } from '../src/viewer/measurement-picking.ts';
import { contactShadowLayout } from '../src/viewer/ContactShadows.tsx';
import { regionsDistance, worldRegions } from '../src/model/measurement-math.ts';
import type { ApartmentMesh } from '../src/viewer/types.ts';
import {
  studySource,
  withSofa,
  upholstered,
  detailVisible,
} from '../docs/assets/render-stage-1/sofa.ts';
import { Cloth, SoftGeometry } from '../docs/assets/render-stage-1/fabric.tsx';
import { withChairPose } from '../docs/assets/render-stage-1/placement.ts';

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
const study = studySource(original);
const fabric = withSofa(study, 'fabric');
const sofa = fabric.parts.filter(upholstered);
test('pilot keeps the plan footprint and original apartment, with the same envelope at both detail levels', () => {
  assert.equal(parseApartmentModel(fabric), fabric);
  assert.equal(sofa.length, 13);
  assert.equal(sofa.filter((p) => p.profile === 'seat').length, 3);
  const target = fabric.measurements!.targets.find((t) => t.id === 'sofa')!;
  assert.ok(Math.abs(target.size[0] - PLAN.living.sofaWidth) < 1e-8);
  assert.ok(Math.abs(target.size[2] - PLAN.living.sofaDepth) < 1e-8);
  assert.match(target.heightSource, /приближение/);
  assert.equal(original.parts.length, 737);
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

test('returning from the original or a cut restores every mesh, surface hit and caster', async (t) => {
  const meshes: ApartmentMesh[] = [],
    caps: THREE.Mesh[] = [];
  const snapshot = (model: typeof study, cutHeight = 1.05, furnitureVisible = true) => {
    const options = { ...DEFAULT_VIEWER_OPTIONS, cutHeight, furnitureVisible };
    return React.createElement(ApartmentScene, {
      model: study,
      presentation: model,
      meshes,
      caps,
      options,
      detail: (p) =>
        detailVisible(model, options) && upholstered(p)
          ? React.createElement(Cloth, { part: p, neutral: false, environment: 0, overview: true })
          : null,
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
  await renderer.update(snapshot(study));
  assert.equal(shown().length, 10);
  await renderer.update(snapshot(fabric));
  check();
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
