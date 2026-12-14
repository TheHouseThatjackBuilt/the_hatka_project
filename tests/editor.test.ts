import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { extend } from '@react-three/fiber';
import * as THREE from 'three';
import { buildApartment } from '../src/modeling/build-apartment.ts';
import {
  catalog,
  focusObject,
  initialEditor,
  paint,
  palette,
  obstruction,
  partColor,
  ROOMS,
  type EditorState,
} from '../src/viewer/editor.ts';
import { withSofa } from '../src/viewer/sofa.ts';
import { ApartmentScene } from '../src/viewer/ApartmentScene.tsx';
import { DEFAULT_VIEWER_OPTIONS } from '../src/viewer/options.ts';
import { createCameraController } from '../src/viewer/camera.ts';
import type { ApartmentMesh } from '../src/viewer/types.ts';
import { contactShadowLayout } from '../src/viewer/ContactShadows.tsx';
import { pickMeasurementSurface } from '../src/viewer/measurement-picking.ts';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
extend({
  Group: THREE.Group,
  Mesh: THREE.Mesh,
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  HemisphereLight: THREE.HemisphereLight,
  DirectionalLight: THREE.DirectionalLight,
  PointLight: THREE.PointLight,
});
const model = withSofa(buildApartment());
const objects = catalog(model);
const item = (id: string) => objects.find((o) => o.id === id)!;
const state: EditorState = { ...initialEditor, active: true };
const options = { ...DEFAULT_VIEWER_OPTIONS, editor: state };
test('catalog has explicit unique membership, diameter and height-aware dimensions', () => {
  const ids = ROOMS.flatMap((r) => [...r.items]);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(objects.length, ids.length);
  assert.equal(item('sofa').parts.length, 13);
  assert.equal(item('bed').room, 'bedroom');
  assert.equal(item('dining-table').target.diameter, 0.9);
  assert.equal(item('living-table').target.diameter, undefined);
  assert.ok(
    objects.every((o) => o.parts.every((p) => p.group === 'furniture' && p.measurementId === o.id)),
  );
  assert.ok(objects.filter((o) => o.slot).every((o) => palette(o)?.choices.length === 5));
  assert.equal(catalog({ ...model, measurements: undefined }).length, 0);
  const height = (h: number) =>
    catalog(model, h).find((o) => o.id === 'kitchen-backsplash-main')!.target.size[1];
  assert.ok(Math.abs(height(0.9) - height(1) - 0.1) < 1e-8);
});
test('editing one finish preserves other materials, pillows, hardware and the immutable source', () => {
  const original = JSON.stringify(model);
  const changes = paint(
    state,
    ['sofa', 'dining-chair-west', 'kitchen-base-2', 'kitchen-backsplash-main'],
    '#789654',
  );
  const tinted = (id: string) => item(id).parts.filter((p) => partColor(p, changes));
  assert.equal(tinted('sofa').length, 7);
  assert.ok(tinted('sofa').every((p) => p.mat === 'studyGraphite'));
  assert.equal(tinted('dining-chair-east').length, 0);
  assert.equal(tinted('dining-chair-west').length, item('dining-chair-west').parts.length);
  assert.ok(tinted('kitchen-base-2').every((p) => p.mat === 'kitchen_wood'));
  assert.equal(tinted('kitchen-backsplash-return').length, 0);
  assert.equal(paint(changes, ['sofa']).colors.sofa, undefined);
  assert.equal(changes.colors.sofa, '#789654');
  assert.equal(JSON.stringify(model), original);
});
test('focus reveals the requested object without unhiding other edits', () => {
  const cabinet = item('kitchen-upper-1');
  assert.equal(obstruction(cabinet, options), null);
  assert.equal(obstruction(cabinet, { ...options, mode: 'cut' }), 'Выше среза');
  const focused = focusObject(
    {
      ...options,
      mode: 'top',
      furnitureVisible: false,
      editor: { ...state, hidden: ['kitchen-upper-1', 'sofa'] },
    },
    cabinet,
  );
  assert.equal(obstruction(cabinet, focused), null);
  assert.equal(focused.mode, 'auto');
  assert.deepEqual(focused.editor!.hidden, ['sofa']);
  assert.equal(focused.editor!.focus?.id, cabinet.id);
  const cutFocused = focusObject(
    {
      ...options,
      mode: 'cut',
      cutHeight: 1.05,
      furnitureVisible: false,
      editor: { ...state, hidden: ['kitchen-upper-1', 'sofa'] },
    },
    cabinet,
  );
  assert.equal(obstruction(cabinet, cutFocused), null);
  assert.equal(cutFocused.mode, 'cut');
  assert.equal(cutFocused.cutHeight, 2.6);
  assert.deepEqual(cutFocused.editor!.hidden, ['sofa']);
  assert.equal(cutFocused.editor!.focus?.id, cabinet.id);
});
test('edited parts, cut surfaces, instance batches and shadow casters agree on hide and reset', async (t) => {
  const meshes: ApartmentMesh[] = [],
    caps: THREE.Mesh[] = [];
  const scene = (editor: EditorState, cutHeight = 1.05) =>
    React.createElement(ApartmentScene, {
      model,
      options: { ...options, mode: 'cut', cutHeight, editor },
      meshes,
      caps,
    });
  const renderer = await ReactThreeTestRenderer.create(scene(state));
  t.after(() => renderer.unmount());
  const id = 'dining-chair-south';
  const chair = meshes.find(
    (m) => m.userData.measurementId === id && m.userData.shape === 'sphere',
  )!;
  const other = meshes.find(
    (m) => m.userData.measurementId === 'dining-chair-east' && m.userData.shape === 'sphere',
  )!;
  const geometry = chair.geometry,
    initial = other.material.color.getHexString();
  const edited = paint(state, [id, 'sofa'], '#aa3300');
  await renderer.update(scene(edited));
  assert.equal(chair.material.color.getHexString(), 'aa3300');
  assert.equal(other.material.color.getHexString(), initial);
  assert.equal(chair.geometry, geometry);
  assert.equal(chair.layers.mask, 1);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 8);
  camera.position.copy(chair.position);
  camera.position.y += 2;
  camera.up.set(0, 0, -1);
  camera.lookAt(chair.position);
  camera.updateMatrixWorld();
  const pick = () =>
    pickMeasurementSurface(
      camera,
      new THREE.Vector2(),
      [{ mesh: chair, part: chair.userData }],
      'cut',
    );
  assert.equal(pick()?.part.measurementId, id);
  await renderer.update(scene(edited, 0.3));
  const capIndex = meshes.findIndex(
    (m) => m.userData.measurementId === 'sofa' && m.userData.name.startsWith('Sofa seat'),
  );
  const cap = caps[capIndex]!;
  assert.ok(!Array.isArray(cap.material));
  assert.equal(
    new THREE.Color((cap.material as THREE.MeshStandardMaterial).color).getHexString(),
    'aa3300',
  );
  await renderer.update(scene({ ...edited, hidden: [id, 'sofa'] }, 0.3));
  assert.equal(pick(), null);
  assert.equal(caps[capIndex], undefined);
  assert.ok(
    !contactShadowLayout(meshes)?.casters.some((m) =>
      [id, 'sofa'].includes(m.userData.measurementId!),
    ),
  );
  await renderer.update(scene(state));
  assert.equal(chair.material.color.getHexString(), initial);
  assert.equal(pick()?.part.measurementId, id);
});
test('camera centres a selected item inside the free area and preserves manual zoom across panel changes', async (t) => {
  const meshes: ApartmentMesh[] = [];
  const renderer = await ReactThreeTestRenderer.create(
    React.createElement(ApartmentScene, { model, options, meshes }),
  );
  t.after(() => renderer.unmount());
  let rect = { left: 180, top: 60, width: 1120, height: 760 };
  const camera = createCameraController(
    {
      clientWidth: 1440,
      clientHeight: 900,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }),
    },
    meshes,
    () => {},
    () => rect,
  );
  camera.setReducedMotion(true);
  camera.setMode('top');
  rect = { ...rect, width: 800 };
  camera.reframeEditor();
  camera.fit(true, 'sofa');
  const center = new THREE.Vector3(...item('sofa').target.origin).project(camera.camera);
  assert.ok(Math.abs((center.x + 1) * 720 - 580) < 1);
  assert.ok(Math.abs((1 - center.y) * 450 - 440) < 1);
  const span = camera.camera.right - camera.camera.left;
  rect = { ...rect, width: 1120 };
  camera.reframeEditor();
  camera.update();
  assert.equal(camera.camera.right - camera.camera.left, span);
  assert.ok(
    Math.abs(
      (new THREE.Vector3(...item('sofa').target.origin).project(camera.camera).x + 1) * 720 - 740,
    ) < 1,
  );
});
