import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { extend } from '@react-three/fiber';
import * as THREE from 'three';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import type { ApartmentModel } from '../src/model/types.ts';
import { ApartmentScene } from '../src/viewer/ApartmentScene.tsx';
import { createCameraController } from '../src/viewer/camera.ts';
import { FoliageGeometry } from '../src/viewer/foliage.tsx';
import { DEFAULT_VIEWER_OPTIONS } from '../src/viewer/options.ts';
import { effectiveCutHeight, UNCLIPPED_CUT_HEIGHT } from '../src/viewer/cut-height.ts';
import { CLIPPED_GROUPS } from '../src/viewer/scene-resources.ts';
import type { ApartmentMesh, FitRect, ViewMode, ViewerOptions } from '../src/viewer/types.ts';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

extend({
  Group: THREE.Group,
  Mesh: THREE.Mesh,
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  HemisphereLight: THREE.HemisphereLight,
  DirectionalLight: THREE.DirectionalLight,
});
const model = buildApartment();
const sceneElement = (model: ApartmentModel, options: ViewerOptions, meshes: ApartmentMesh[]) =>
  React.createElement(ApartmentScene, { model, options, meshes });

async function setup(width = 1200, height = 700) {
  const meshes: ApartmentMesh[] = [];
  const options: ViewerOptions = { ...DEFAULT_VIEWER_OPTIONS };
  const scene = () => React.createElement(ApartmentScene, { model, options, meshes });
  const renderer = await ReactThreeTestRenderer.create(scene());
  const area = {
    clientWidth: width,
    clientHeight: height,
    getBoundingClientRect: () => ({
      left: 20,
      top: 100,
      width: area.clientWidth,
      height: area.clientHeight,
    }),
  };
  const controller = createCameraController(area, meshes, () => {});
  return { renderer, meshes, options, controller, area };
}

function assertFiniteCamera(controller: ReturnType<typeof createCameraController>) {
  const values = [
    ...controller.camera.position.toArray(),
    ...controller.camera.projectionMatrix.elements,
    ...controller.camera.matrixWorld.elements,
  ];
  assert.ok(values.every(Number.isFinite), 'camera matrices must remain finite');
}

test('adjustable cut preserves meshes, updates caps and fit, and top retains its fixed height', async (t) => {
  const { renderer, meshes, options, area } = await setup();
  t.after(() => renderer.unmount());
  const originals = [...meshes];
  const caps: THREE.Mesh[] = [];
  const controller = createCameraController(
    area,
    meshes,
    () => {},
    undefined,
    undefined,
    () => effectiveCutHeight(options.mode, options.cutHeight),
  );
  for (const mode of ['cut', 'top', 'full', 'cut'] as const) {
    options.mode = mode;
    for (const height of [0.3, 1.05, 2.4, 2.7]) {
      options.cutHeight = height;
      await renderer.update(React.createElement(ApartmentScene, { model, options, meshes, caps }));
      const effective = effectiveCutHeight(mode, height);
      meshes.forEach((mesh, index) => {
        assert.equal(mesh, originals[index]);
        const clippable = CLIPPED_GROUPS.has(mesh.userData.group);
        const clipped =
          clippable &&
          mode !== 'full' &&
          mesh.userData.pos[1] + mesh.userData.size[1] / 2 > effective + 1e-7;
        assert.equal(mesh.material.clippingPlanes?.length, clippable ? 1 : 0);
        if (clippable)
          assert.equal(
            mesh.material.clippingPlanes![0]!.constant,
            clipped ? effective : UNCLIPPED_CUT_HEIGHT,
            'coplanar top faces and unclipped parts must use standing clipping plane',
          );
        if (mesh.userData.group === 'furniture')
          assert.equal(
            mesh.visible,
            mesh.userData.mat !== 'projection' &&
              (mode === 'full' ||
                mesh.userData.pos[1] - mesh.userData.size[1] / 2 < effective - 1e-7),
          );
      });
      caps.forEach((cap, index) => {
        assert.equal(cap.position.y, effective - 0.002);
        const part = model.parts[index]!;
        assert.ok(part.pos[1] - part.size[1] / 2 < effective);
        assert.ok(part.pos[1] + part.size[1] / 2 > effective);
      });
      controller.setMode(mode);
      controller.fit();
      const bounds = projectedVisibleBounds(meshes, controller, mode);
      assert.ok(
        Math.max(
          Math.abs(bounds.minX),
          Math.abs(bounds.maxX),
          Math.abs(bounds.minY),
          Math.abs(bounds.maxY),
        ) <= 0.881,
      );
    }
  }
});

function projectedVisibleBounds(
  meshes: ApartmentMesh[],
  controller: ReturnType<typeof createCameraController>,
  mode: ViewMode,
) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const point = new THREE.Vector3();
  for (const mesh of meshes) {
    if (!mesh.visible || !mesh.parent?.visible) continue;
    const part = mesh.userData;
    const bottom = part.pos[1] - part.size[1] / 2;
    const clippingPlane = mode === 'full' ? undefined : mesh.material.clippingPlanes?.[0];
    const top = Math.min(clippingPlane?.constant ?? Infinity, part.pos[1] + part.size[1] / 2);
    if (top < bottom) continue;
    const cosine = Math.cos(part.rot);
    const sine = Math.sin(part.rot);
    for (const x of [-part.size[0] / 2, part.size[0] / 2])
      for (const y of [bottom, top])
        for (const z of [-part.size[2] / 2, part.size[2] / 2]) {
          point
            .set(part.pos[0] + cosine * x + sine * z, y, part.pos[2] - sine * x + cosine * z)
            .project(controller.camera);
          minX = Math.min(minX, point.x);
          maxX = Math.max(maxX, point.x);
          minY = Math.min(minY, point.y);
          maxY = Math.max(maxY, point.y);
        }
  }
  return { minX, maxX, minY, maxY };
}

test('all model objects retain geometry, materials and transforms in R3F scene', async (t) => {
  const { renderer, meshes } = await setup();
  t.after(() => renderer.unmount());
  assert.equal(model.metadata.ceilingHeight, 2.7);
  assert.equal(meshes.length, model.parts.length);
  meshes.forEach((mesh, index) => {
    const part = model.parts[index]!;
    const material = model.materials[part.mat]!;
    assert.equal(mesh.name, part.name);
    assert.deepEqual(mesh.position.toArray(), part.pos);
    assert.deepEqual(mesh.scale.toArray(), part.size);
    assert.equal(mesh.rotation.y, part.rot);
    if (mesh.geometry instanceof FoliageGeometry) {
      assert.ok(mesh.material.vertexColors);
      assert.equal(mesh.geometry.attributes.position!.count, mesh.geometry.attributes.color!.count);
    } else
      assert.equal(
        `#${mesh.material.color.getHexString()}`,
        part.mat === 'wall' ? '#f2eee8' : material[1],
      );
    if (part.mat === 'wall') {
      assert.equal(mesh.material.roughness, 0.92);
      assert.equal(mesh.material.metalness, 0);
      assert.equal(material[1], '#eeeae2', 'source palette must remain unchanged');
    }
  });
  assert.equal(renderer.scene.findByProps({ name: 'ceiling' }).instance.visible, false);
});

test('mode, furniture, labels and pan updates preserve meshes and resources', async (t) => {
  const { renderer, meshes, options } = await setup();
  t.after(() => renderer.unmount());
  const originalMeshes = [...meshes];
  const geometries = meshes.map((mesh) => mesh.geometry);
  const materials = meshes.map((mesh) => mesh.material);
  for (const mode of ['cut', 'full', 'top'] as const) {
    const nextOptions = {
      ...options,
      mode,
      furnitureVisible: false,
      labelsVisible: false,
      panMode: true,
    };
    await renderer.update(sceneElement(model, nextOptions, meshes));
    meshes.forEach((mesh, index) => assert.equal(mesh, originalMeshes[index]));
    assert.equal(renderer.scene.findByProps({ name: 'furniture' }).instance.visible, false);
    meshes.forEach((mesh, index) => {
      assert.equal(mesh.geometry, geometries[index]);
      assert.equal(mesh.material, materials[index]);
    });
  }
  const nextOptions = { ...options, furnitureVisible: true, labelsVisible: true, panMode: false };
  await renderer.update(sceneElement(model, nextOptions, meshes));
  assert.equal(renderer.scene.findByProps({ name: 'furniture' }).instance.visible, true);
});

test('cutaway hides wall cabinets and full-height mode restores them', async (t) => {
  const { renderer, meshes, options } = await setup();
  t.after(() => renderer.unmount());
  const cabinet = () => meshes.find((mesh) => mesh.name === 'Kitchen wall cabinet 1')!;
  const wall = () => meshes.find((mesh) => mesh.name === 'West exterior')!;
  await renderer.update(sceneElement(model, { ...options, mode: 'cut' }, meshes));
  assert.equal(cabinet().visible, false);
  assert.equal(wall().material.clippingPlanes?.[0]?.constant, 1.05);
  await renderer.update(sceneElement(model, { ...options, mode: 'full' }, meshes));
  assert.equal(cabinet().visible, true);
  assert.equal(wall().material.clippingPlanes?.length, 1);
  assert.equal(wall().material.clippingPlanes?.[0]?.constant, UNCLIPPED_CUT_HEIGHT);
});

for (const [width, height] of [
  [1200, 700],
  [360, 500],
]) {
  test(`fit keeps visible model inside viewport at ${width}×${height}`, async (t) => {
    const { renderer, meshes, controller, options } = await setup(width, height);
    t.after(() => renderer.unmount());
    for (const mode of ['auto', 'cut', 'full', 'top'] as const) {
      await renderer.update(sceneElement(model, { ...options, mode }, meshes));
      controller.setMode(mode);
      controller.update();
      for (const mesh of meshes) {
        if (!mesh.visible || !mesh.parent?.visible) continue;
        mesh.updateWorldMatrix(true, false);
        const clipConstant = mesh.material.clippingPlanes?.[0]?.constant;
        for (const x of [-0.5, 0.5])
          for (const y of [-0.5, 0.5])
            for (const z of [-0.5, 0.5]) {
              const point = new THREE.Vector3(x, y, z).applyMatrix4(mesh.matrixWorld);
              if (
                mode !== 'full' &&
                ['walls', 'windows', 'doors', 'furniture'].includes(mesh.parent.name)
              ) {
                if (mode === 'auto') {
                  if (clipConstant !== undefined) point.y = Math.min(point.y, clipConstant);
                } else {
                  point.y = Math.min(point.y, 1.05);
                }
              }
              point.project(controller.camera);
              assert.ok(
                Math.abs(point.x) <= 0.881 && Math.abs(point.y) <= 0.881,
                `${mode}: ${mesh.name} outside viewport`,
              );
            }
      }
    }
  });
}

test('directional light target has expected world coordinates', async (t) => {
  const { renderer } = await setup();
  t.after(() => renderer.unmount());
  const light = renderer.scene.instance.children.find(
    (node) => node instanceof THREE.DirectionalLight && node.castShadow,
  ) as THREE.DirectionalLight;
  assert.ok(light);
  const target = light.target;
  target.updateWorldMatrix(true, false);
  assert.deepEqual(target.getWorldPosition(new THREE.Vector3()).toArray(), [5, 0, 4]);
});

test('graphics changes replace only sunlight and release its shadow map', async (t) => {
  const { renderer, meshes, options } = await setup();
  t.after(() => renderer.unmount());
  const originalMeshes = [...meshes];
  const materials = meshes.map((mesh) => mesh.material);
  let previous = renderer.scene.findByProps({ name: 'sunlight' })
    .instance as THREE.DirectionalLight;
  for (const [performanceProfile, size] of [
    ['quality', 2048],
    ['performance', 0],
    ['balanced', 1024],
    ['quality', 2048],
  ] as const) {
    const map = new THREE.WebGLRenderTarget(4, 4);
    previous.shadow.map = map;
    let released = 0;
    map.addEventListener('dispose', () => released++);
    await renderer.update(sceneElement(model, { ...options, performanceProfile }, meshes));
    const light = renderer.scene.findByProps({ name: 'sunlight' })
      .instance as THREE.DirectionalLight;
    assert.notEqual(light, previous);
    assert.equal(released, 1);
    assert.equal(light.castShadow, size > 0);
    assert.deepEqual(light.shadow.mapSize.toArray(), [size || 1, size || 1]);
    light.target.updateWorldMatrix(true, false);
    assert.deepEqual(light.target.getWorldPosition(new THREE.Vector3()).toArray(), [5, 0, 4]);
    meshes.forEach((mesh, index) => {
      assert.equal(mesh, originalMeshes[index]);
      assert.equal(mesh.material, materials[index]);
      assert.equal(mesh.material.envMapIntensity, performanceProfile === 'quality' ? 0.25 : 0);
    });
    previous = light;
  }
});

test('fit preserves the user view direction and centers every mode after interaction', async (t) => {
  const { renderer, meshes, controller, options } = await setup();
  t.after(() => renderer.unmount());
  for (const mode of ['auto', 'cut', 'full', 'top'] as const) {
    await renderer.update(sceneElement(model, { ...options, mode }, meshes));
    controller.setMode(mode);
    controller.rotate(0.8, 0.2);
    controller.panPixels(120, -70);
    controller.zoomAt(1.6, 600, 350);
    controller.update();
    const quaternion = controller.camera.quaternion.clone();
    controller.fit();
    controller.update();
    assert.ok(controller.camera.quaternion.angleTo(quaternion) < 1e-7);
    const bounds = projectedVisibleBounds(meshes, controller, mode);
    assert.ok(
      Math.max(
        Math.abs(bounds.minX),
        Math.abs(bounds.maxX),
        Math.abs(bounds.minY),
        Math.abs(bounds.maxY),
      ) <= 0.881,
    );
    assert.ok(Math.abs(bounds.minX + bounds.maxX) < 1e-8);
    assert.ok(Math.abs(bounds.minY + bounds.maxY) < 1e-8);
    assert.ok(
      Math.abs(Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2 - 0.88) < 1e-8,
    );
  }
});

test('fit uses the measurement area for desktop and mobile layouts', async (t) => {
  const cases = [
    [1440, 900, { left: 184, top: 64, width: 1176, height: 788 }],
    [390, 844, { left: 8, top: 170, width: 374, height: 380 }],
    [960, 600, { left: 184, top: 64, width: 420, height: 488 }],
  ] as const;
  for (const [width, height, fitRect] of cases) {
    const { renderer, meshes, options, area } = await setup(width, height);
    t.after(() => renderer.unmount());
    const controller = createCameraController(
      area,
      meshes,
      () => {},
      () => fitRect,
    );
    for (const mode of ['auto', 'cut', 'full', 'top'] as const) {
      await renderer.update(sceneElement(model, { ...options, mode }, meshes));
      controller.setMode(mode);
      controller.rotate(0.8, 0.2);
      controller.panPixels(120, -70);
      controller.zoomAt(1.6, 600, 350);
      controller.update();
      const quaternion = controller.camera.quaternion.clone();
      controller.fit();
      controller.update();
      assert.ok(controller.camera.quaternion.angleTo(quaternion) < 1e-7);
      const bounds = projectedVisibleBounds(meshes, controller, mode);
      const toPixelX = (ndc: number) => ((ndc + 1) / 2) * width;
      const toPixelY = (ndc: number) => ((1 - ndc) / 2) * height;
      const modelWidth = toPixelX(bounds.maxX) - toPixelX(bounds.minX);
      const modelHeight = toPixelY(bounds.minY) - toPixelY(bounds.maxY);
      assert.ok(
        Math.abs(
          (toPixelX(bounds.minX) + toPixelX(bounds.maxX)) / 2 - (fitRect.left + fitRect.width / 2),
        ) < 1e-6,
      );
      assert.ok(
        Math.abs(
          (toPixelY(bounds.minY) + toPixelY(bounds.maxY)) / 2 - (fitRect.top + fitRect.height / 2),
        ) < 1e-6,
      );
      assert.ok(
        Math.abs(Math.max(modelWidth / fitRect.width, modelHeight / fitRect.height) - 0.88) < 1e-6,
      );
    }
  }
});

test('fit ignores rect changes until explicitly requested and remains idempotent', async (t) => {
  const { renderer, meshes, options, area } = await setup(960, 600);
  t.after(() => renderer.unmount());
  let fitRect = { left: 184, top: 64, width: 420, height: 488 };
  const controller = createCameraController(
    area,
    meshes,
    () => {},
    () => fitRect,
  );
  await renderer.update(sceneElement(model, { ...options, mode: 'cut' }, meshes));
  controller.fit();
  controller.update();
  const before = controller.camera.matrixWorld.clone();
  fitRect = { left: 8, top: 170, width: 374, height: 380 };
  controller.update();
  assert.deepEqual(controller.camera.matrixWorld.elements, before.elements);
  controller.fit();
  controller.update();
  const after = controller.camera.matrixWorld.clone();
  controller.fit();
  controller.update();
  assert.ok(
    after.elements.every(
      (value, index) => Math.abs(value - controller.camera.matrixWorld.elements[index]!) < 1e-9,
    ),
  );
});

test('fit falls back to the full canvas and clips partial out-of-bounds rects', async (t) => {
  const values: [FitRect | undefined, FitRect][] = [
    [undefined, { left: 0, top: 0, width: 390, height: 300 }],
    [
      { left: 500, top: 500, width: 30, height: 30 },
      { left: 0, top: 0, width: 390, height: 300 },
    ],
    [
      { left: 0, top: 0, width: 0, height: 0 },
      { left: 0, top: 0, width: 390, height: 300 },
    ],
    [
      { left: Number.NaN, top: 0, width: 20, height: 20 },
      { left: 0, top: 0, width: 390, height: 300 },
    ],
    [
      { left: -100, top: -50, width: 300, height: 200 },
      { left: 0, top: 0, width: 200, height: 150 },
    ],
  ];
  for (const [requested, expected] of values) {
    const { renderer, meshes, options, area } = await setup(390, 300);
    t.after(() => renderer.unmount());
    const controller = createCameraController(
      area,
      meshes,
      () => {},
      () => requested,
    );
    await renderer.update(sceneElement(model, { ...options, mode: 'cut' }, meshes));
    controller.fit();
    controller.update();
    assertFiniteCamera(controller);
    const bounds = projectedVisibleBounds(meshes, controller, 'cut');
    const toPixelX = (ndc: number) => ((ndc + 1) / 2) * area.clientWidth;
    const toPixelY = (ndc: number) => ((1 - ndc) / 2) * area.clientHeight;
    assert.ok(
      Math.abs(
        (toPixelX(bounds.minX) + toPixelX(bounds.maxX)) / 2 - (expected.left + expected.width / 2),
      ) < 1e-6,
    );
    assert.ok(
      Math.abs(
        (toPixelY(bounds.minY) + toPixelY(bounds.maxY)) / 2 - (expected.top + expected.height / 2),
      ) < 1e-6,
    );
  }
});

test('repeated fit is projection and position idempotent', async (t) => {
  const { renderer, controller } = await setup();
  t.after(() => renderer.unmount());
  controller.rotate(0.8, 0.2);
  controller.panPixels(80, -40);
  controller.zoomAt(1.3);
  controller.fit();
  controller.update();
  const firstPosition = controller.camera.position.clone();
  const firstProjection = controller.camera.projectionMatrix.clone();
  controller.fit();
  controller.update();
  assert.ok(controller.camera.position.distanceTo(firstPosition) < 1e-9);
  assert.ok(
    controller.camera.projectionMatrix.elements.every(
      (value, index) => Math.abs(value - firstProjection.elements[index]!) < 1e-9,
    ),
  );
});

test('fit produces the same projection after portrait and landscape resize', async (t) => {
  const { renderer, meshes, controller, area } = await setup(360, 700);
  t.after(() => renderer.unmount());
  controller.rotate(0.45, -0.1);
  area.clientWidth = 1100;
  area.clientHeight = 600;
  controller.fit();
  controller.update();
  const resizedProjection = controller.camera.projectionMatrix.clone();
  const fresh = createCameraController({ ...area }, meshes, () => {});
  fresh.rotate(0.45, -0.1);
  fresh.fit();
  fresh.update();
  assert.ok(
    resizedProjection.elements.every(
      (value, index) => Math.abs(value - fresh.camera.projectionMatrix.elements[index]!) < 1e-9,
    ),
  );
});

test('zero-sized viewport keeps camera finite and recovers after resize', async (t) => {
  const { renderer, meshes, controller, area } = await setup();
  t.after(() => renderer.unmount());
  for (const [width, height] of [
    [0, 600],
    [900, 0],
    [0, 0],
  ]) {
    area.clientWidth = width!;
    area.clientHeight = height!;
    controller.update();
    controller.fit();
    controller.panPixels(20, 30);
    controller.zoomAt(2, 20, 30);
    assertFiniteCamera(controller);
  }
  area.clientWidth = 900;
  area.clientHeight = 600;
  // A deferred fit must recover on the first visible frame without another fit command.
  controller.update();
  assertFiniteCamera(controller);
  assert.ok(
    Math.max(...Object.values(projectedVisibleBounds(meshes, controller, 'cut')).map(Math.abs)) <=
      0.881,
  );
});

test('extreme positive zoom factors remain finite and fit restores the full view', async (t) => {
  const { renderer, meshes, controller } = await setup();
  t.after(() => renderer.unmount());
  controller.zoomAt(Number.MAX_VALUE);
  controller.zoomAt(Number.MIN_VALUE);
  controller.update();
  assertFiniteCamera(controller);
  controller.fit();
  controller.update();
  assertFiniteCamera(controller);
  const bounds = projectedVisibleBounds(meshes, controller, 'cut');
  assert.ok(
    Math.max(
      Math.abs(bounds.minX),
      Math.abs(bounds.maxX),
      Math.abs(bounds.minY),
      Math.abs(bounds.maxY),
    ) <= 0.881,
  );
});

test('furniture cut caps follow furniture visibility and mode', async (t) => {
  const { renderer, meshes, options } = await setup();
  t.after(() => renderer.unmount());
  const caps = () =>
    renderer.scene
      .findByProps({ name: 'cutCaps' })
      .children.filter((node) => node.instance.userData.group === 'furniture');
  await renderer.update(
    sceneElement(model, { ...options, mode: 'cut', furnitureVisible: true }, meshes),
  );
  assert.ok(caps().length > 0);
  assert.ok(caps().every((node) => node.instance.visible));
  await renderer.update(
    sceneElement(model, { ...options, mode: 'top', furnitureVisible: false }, meshes),
  );
  assert.ok(caps().every((node) => !node.instance.visible));
  await renderer.update(
    sceneElement(model, { ...options, mode: 'full', furnitureVisible: true }, meshes),
  );
  assert.equal(renderer.scene.findByProps({ name: 'cutCaps' }).instance.visible, false);
  await renderer.update(sceneElement(model, { ...options, mode: 'cut' }, meshes));
  assert.ok(caps().every((node) => node.instance.visible));
  assert.equal(renderer.scene.findByProps({ name: 'cutCaps' }).instance.visible, true);
});

test('mount and remount dispose each resource once and allocate fresh resources', async () => {
  const originalGeometryDispose = THREE.BufferGeometry.prototype.dispose;
  const originalMaterialDispose = THREE.Material.prototype.dispose;
  const geometries = new Map<THREE.BufferGeometry, number>();
  const materials = new Map<THREE.Material, number>();
  THREE.BufferGeometry.prototype.dispose = function () {
    geometries.set(this, (geometries.get(this) ?? 0) + 1);
    originalGeometryDispose.call(this);
  };
  THREE.Material.prototype.dispose = function () {
    materials.set(this, (materials.get(this) ?? 0) + 1);
    originalMaterialDispose.call(this);
  };
  try {
    const meshes: ApartmentMesh[] = [];
    const options = { ...DEFAULT_VIEWER_OPTIONS };
    const foliageCount = model.parts.filter(
      (p) => p.mat === 'leaf' || p.mat === 'leaf_dark' || p.name === 'Dining vase spray',
    ).length;
    for (let mount = 0; mount < 2; mount++) {
      const renderer = await ReactThreeTestRenderer.create(
        React.createElement(React.StrictMode, null, sceneElement(model, options, meshes)),
      );
      assert.equal(new Set(meshes.map((mesh) => mesh.geometry)).size, 3 + foliageCount);
      assert.ok(meshes.every((mesh) => !geometries.has(mesh.geometry)));
      await renderer.unmount();
      assert.equal(meshes.filter(Boolean).length, 0);
    }
    assert.equal(geometries.size, 2 * (3 + foliageCount));
    assert.equal(
      materials.size,
      2 * (model.parts.length + Object.keys(model.materials).length + 1),
    );
    assert.ok([...geometries.values(), ...materials.values()].every((count) => count === 1));
  } finally {
    THREE.BufferGeometry.prototype.dispose = originalGeometryDispose;
    THREE.Material.prototype.dispose = originalMaterialDispose;
  }
});

test('zoom preserves the world point under the cursor', async (t) => {
  const { renderer, controller, area } = await setup();
  t.after(() => renderer.unmount());
  controller.setMode('cut');
  controller.update();
  const anchor = new THREE.Vector3(0.3, -0.2, 0).unproject(controller.camera);
  const rect = area.getBoundingClientRect();
  for (const factor of [1.15, 1.15, 0.8, 1.4])
    controller.zoomAt(factor, rect.left + rect.width * 0.65, rect.top + rect.height * 0.6);
  controller.update();
  const projected = anchor.project(controller.camera);
  assert.ok(Math.abs(projected.x - 0.3) < 1e-9);
  assert.ok(Math.abs(projected.y + 0.2) < 1e-9);
});

test('camera presets interpolate for 450ms without a start jump and then stop requesting frames', async (t) => {
  const { renderer, meshes, area } = await setup();
  t.after(() => renderer.unmount());
  let time = 0,
    requests = 0;
  const controller = createCameraController(
    area,
    meshes,
    () => requests++,
    undefined,
    () => time,
  );
  controller.setMode('cut');
  controller.rotate(0.8, -0.2);
  controller.panPixels(70, 30);
  controller.update();
  const start = controller.camera.matrixWorld.clone();
  const projection = controller.camera.projectionMatrix.clone();
  controller.setMode('full', true);
  assert.ok(
    start.elements.every((v, i) => Math.abs(v - controller.camera.matrixWorld.elements[i]!) < 1e-9),
  );
  assert.ok(
    projection.elements.every(
      (v, i) => Math.abs(v - controller.camera.projectionMatrix.elements[i]!) < 1e-9,
    ),
  );
  time = 225;
  controller.advance();
  controller.update();
  const middle = controller.camera.matrixWorld.clone();
  assert.notDeepEqual(middle.elements, start.elements);
  time = 450;
  controller.advance();
  controller.update();
  assert.notDeepEqual(controller.camera.matrixWorld.elements, middle.elements);
  const end = controller.camera.matrixWorld.clone();
  const count = requests;
  time = 1000;
  controller.advance();
  controller.update();
  assert.equal(requests, count);
  assert.deepEqual(controller.camera.matrixWorld.elements, end.elements);
});

test('fit preserves the current angle, reset restores the preset, and input interrupts a transition', async (t) => {
  const { renderer, meshes, area } = await setup();
  t.after(() => renderer.unmount());
  let time = 0;
  const controller = createCameraController(
    area,
    meshes,
    () => {},
    undefined,
    () => time,
  );
  controller.setMode('cut');
  const initial = controller.camera.quaternion.clone();
  controller.rotate(1, -0.2);
  controller.update();
  const rotated = controller.camera.quaternion.clone();
  controller.fit(true);
  time += 450;
  controller.advance();
  controller.update();
  assert.ok(rotated.angleTo(controller.camera.quaternion) < 1e-7);
  controller.reset(true);
  time += 450;
  controller.advance();
  controller.update();
  assert.ok(initial.angleTo(controller.camera.quaternion) < 1e-7);
  controller.setMode('top', true);
  time += 150;
  controller.advance();
  controller.update();
  controller.panPixels(20, 10);
  controller.update();
  const interrupted = controller.camera.matrixWorld.clone();
  time += 1000;
  controller.advance();
  controller.update();
  assert.deepEqual(interrupted.elements, controller.camera.matrixWorld.elements);
});

test('damped gestures settle independent of frame rate and reduced motion completes immediately', async (t) => {
  const { renderer, meshes, area } = await setup();
  t.after(() => renderer.unmount());
  const results: number[][] = [];
  for (const step of [1000 / 30, 1000 / 144]) {
    let time = 0,
      requests = 0;
    const controller = createCameraController(
      area,
      meshes,
      () => requests++,
      undefined,
      () => time,
    );
    controller.setMode('cut');
    controller.rotate(0.8, -0.1, true);
    for (; time < 1000; time += step) {
      controller.advance();
      controller.update();
    }
    const count = requests;
    controller.advance();
    assert.equal(requests, count);
    results.push(controller.camera.matrixWorld.elements.slice());
    controller.reset(true);
    controller.setReducedMotion(true);
    controller.update();
    const reset = controller.camera.quaternion.clone();
    controller.rotate(0.8, 0, true);
    controller.update();
    assert.ok(reset.angleTo(controller.camera.quaternion) > 0.5);
    controller.reset(true);
    controller.update();
    assert.ok(reset.angleTo(controller.camera.quaternion) < 1e-7);
    const reducedCount = requests;
    time += 1000;
    controller.advance();
    assert.equal(requests, reducedCount);
  }
  assert.ok(results[0]!.every((v, i) => Math.abs(v - results[1]![i]!) < 1e-9));
});

test('zoom interrupts motion, preserves the cursor anchor, and hidden presets recover finitely', async (t) => {
  const { renderer, meshes, area } = await setup();
  t.after(() => renderer.unmount());
  let time = 0;
  const controller = createCameraController(
    area,
    meshes,
    () => {},
    undefined,
    () => time,
  );
  controller.setMode('cut');
  controller.setMode('top', true);
  time = 200;
  controller.advance();
  controller.update();
  const anchor = new THREE.Vector3(0.3, -0.2, 0).unproject(controller.camera);
  controller.zoomAt(1.4, 20 + area.clientWidth * 0.65, 100 + area.clientHeight * 0.6);
  time = 1000;
  controller.advance();
  controller.update();
  anchor.project(controller.camera);
  assert.ok(Math.abs(anchor.x - 0.3) < 1e-9 && Math.abs(anchor.y + 0.2) < 1e-9);
  area.clientWidth = 0;
  controller.setMode('full', true);
  controller.advance();
  controller.update();
  assertFiniteCamera(controller);
  area.clientWidth = 1200;
  controller.advance();
  controller.update();
  assertFiniteCamera(controller);
  assert.ok(
    Math.max(...Object.values(projectedVisibleBounds(meshes, controller, 'full')).map(Math.abs)) <=
      0.881,
  );
});

test('replacement presets take the shortest arc, use cubic easing, and damped pan settles exactly', async (t) => {
  const { renderer, meshes, area } = await setup();
  t.after(() => renderer.unmount());
  let time = 0;
  const controller = createCameraController(
    area,
    meshes,
    () => {},
    undefined,
    () => time,
  );
  controller.setMode('cut');
  controller.rotate(4 * Math.PI + 0.8, 0);
  controller.update();
  controller.reset(true);
  time = 112.5;
  controller.advance();
  controller.update();
  const direction = controller.camera.getWorldDirection(new THREE.Vector3()).negate();
  assert.ok(Math.abs(Math.atan2(direction.x, direction.z) - (-0.2 + 0.8 * (1 - 0.0625))) < 1e-9);
  const displayed = controller.camera.matrixWorld.clone();
  controller.setMode('top', true);
  assert.ok(
    displayed.elements.every(
      (v, i) => Math.abs(v - controller.camera.matrixWorld.elements[i]!) < 1e-9,
    ),
  );
  time += 450;
  controller.advance();
  controller.update();
  assert.ok(controller.camera.getWorldDirection(direction).y < -0.99999);
  controller.setMode('cut');
  const direct = createCameraController(area, meshes, () => {});
  direct.setMode('cut');
  direct.panPixels(120, -40);
  direct.update();
  controller.panPixels(120, -40, true);
  for (let i = 0; i < 100; i++) {
    time += 10;
    controller.advance();
    controller.update();
  }
  assert.ok(controller.camera.position.distanceTo(direct.camera.position) < 1e-9);
  controller.rotate(0, -100, true);
  for (let i = 0; i < 100; i++) {
    time += 10;
    controller.advance();
    controller.update();
  }
  assert.ok(Math.abs(controller.camera.getWorldDirection(direction).y + Math.sin(0.3)) < 1e-9);
});
