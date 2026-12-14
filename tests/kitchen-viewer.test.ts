import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { extend } from '@react-three/fiber';
import * as THREE from 'three';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import { withKitchenHeight } from '../src/model/kitchen-height.ts';
import { ApartmentScene } from '../src/viewer/ApartmentScene.tsx';
import { kitchenSurfaceShader } from '../src/viewer/kitchen-surface.ts';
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
  assert.equal(renderer.scene.findAllByType('PointLight').length, 0);
  options.furnitureVisible = false;
  await renderer.update(scene());
  assert.equal(renderer.scene.findAllByType('PointLight').length, 0);
});

test('kitchenSurfaceShader keeps a constant cache key across lightHeight and updates LED uniforms in place', () => {
  const unlit = kitchenSurfaceShader('tile', [0.1, 0.2]);
  const litLow = kitchenSurfaceShader('tile', [0.1, 0.2], 1.45);
  const litHigh = kitchenSurfaceShader('tile', [0.1, 0.2], 1.55);

  const expectedKey = unlit.customProgramCacheKey();
  assert.equal(litLow.customProgramCacheKey(), expectedKey);
  assert.equal(litHigh.customProgramCacheKey(), expectedKey);

  const shader = {
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: [
      '#include <common>',
      '#include <map_fragment>',
      '#include <roughnessmap_fragment>',
      '#include <normal_fragment_maps>',
      '#include <emissivemap_fragment>',
      '#include <lights_fragment_end>',
    ].join('\n'),
    uniforms: {} as Record<string, { value: unknown }>,
  };

  const originalCallback = unlit.onBeforeCompile;
  unlit.onBeforeCompile(shader as never, {} as never);

  assert.equal(shader.uniforms.kitchenLedHeight?.value, 0);
  assert.equal(shader.uniforms.kitchenLedStrength?.value, 0);

  const heightUniform = shader.uniforms.kitchenLedHeight;
  const strengthUniform = shader.uniforms.kitchenLedStrength;

  unlit.setLed?.(1.48);
  assert.equal(shader.uniforms.kitchenLedHeight, heightUniform);
  assert.equal(shader.uniforms.kitchenLedStrength, strengthUniform);
  assert.equal(heightUniform?.value, 1.48);
  assert.equal(strengthUniform?.value, 0.1);
  assert.equal(unlit.onBeforeCompile, originalCallback);
  assert.equal(unlit.customProgramCacheKey(), expectedKey);

  unlit.setLed?.(undefined);
  assert.equal(shader.uniforms.kitchenLedHeight, heightUniform);
  assert.equal(shader.uniforms.kitchenLedStrength, strengthUniform);
  assert.equal(heightUniform?.value, 0);
  assert.equal(strengthUniform?.value, 0);
  assert.equal(unlit.onBeforeCompile, originalCallback);
  assert.equal(unlit.customProgramCacheKey(), expectedKey);
});
