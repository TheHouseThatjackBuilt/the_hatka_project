import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { extend } from '@react-three/fiber';
import * as THREE from 'three';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import { withKitchenHeight } from '../src/model/kitchen-height.ts';
import { ApartmentScene } from '../src/viewer/ApartmentScene.tsx';
import { DEFAULT_VIEWER_OPTIONS } from '../src/viewer/options.ts';
import type { ApartmentMesh, ViewerOptions } from '../src/viewer/types.ts';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
extend({
  Group: THREE.Group,
  Mesh: THREE.Mesh,
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  HemisphereLight: THREE.HemisphereLight,
  DirectionalLight: THREE.DirectionalLight,
  PointLight: THREE.PointLight,
});

test('height comparison updates the same meshes, materials and picking data without rebuilding scene resources', async (t) => {
  const model = buildApartment();
  const meshes: ApartmentMesh[] = [];
  const options: ViewerOptions = { ...DEFAULT_VIEWER_OPTIONS, mode: 'full', kitchenHeight: 0.95 };
  const scene = () => React.createElement(ApartmentScene, { model, options, meshes });
  const renderer = await ReactThreeTestRenderer.create(scene());
  t.after(() => renderer.unmount());
  const originals = meshes.map((mesh) => ({
    mesh,
    geometry: mesh.geometry,
    material: mesh.material,
    shader: mesh.material.onBeforeCompile,
    key: mesh.material.customProgramCacheKey(),
  }));
  for (const height of [0.9, 1, 0.95] as const) {
    options.kitchenHeight = height;
    await renderer.update(scene());
    const expected = withKitchenHeight(model, height);
    meshes.forEach((mesh, index) => {
      assert.equal(mesh, originals[index]!.mesh);
      assert.equal(mesh.geometry, originals[index]!.geometry);
      assert.equal(mesh.material, originals[index]!.material);
      assert.equal(mesh.material.onBeforeCompile, originals[index]!.shader);
      assert.equal(mesh.material.customProgramCacheKey(), originals[index]!.key);
      assert.deepEqual(mesh.userData, expected.parts[index]);
      assert.deepEqual(mesh.position.toArray(), expected.parts[index]!.pos);
      assert.deepEqual(mesh.scale.toArray(), expected.parts[index]!.size);
    });
  }
  const glass = meshes.find((mesh) => mesh.userData.mat === 'door_glass')!;
  assert.ok(glass.material.bumpMap);
  assert.equal(renderer.scene.findAllByType('PointLight').length, 3);
  options.furnitureVisible = false;
  await renderer.update(scene());
  assert.equal(renderer.scene.findAllByType('PointLight').length, 0);
});
