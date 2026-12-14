import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  Plane,
  Vector2,
  Vector3,
} from 'three';
import { isPickedPointVisible, pickMeasurementSurface } from '../src/viewer/measurement-picking.ts';
import { AUTO_CUT_HEIGHT, UNCLIPPED_CUT_HEIGHT } from '../src/viewer/cut-height.ts';
import type { ModelPart } from '../src/model/types.ts';

test('picking maps custom-height cut caps and discards clipped wall hits above them', () => {
  const geometry = new BoxGeometry(1, 1, 1),
    material = new MeshBasicMaterial();
  const part: ModelPart = {
    name: 'wall',
    shape: 'box',
    pos: [0, 1.35, 0],
    size: [2, 2.7, 1],
    rot: 0,
    mat: 'wall',
    group: 'walls',
    measurementId: 'wall',
  };
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...part.pos);
  mesh.scale.set(...part.size);
  const cap = new Mesh(geometry, material);
  cap.position.y = 0.298;
  cap.scale.set(2, 0.008, 1);
  const group = new Group();
  group.add(mesh, cap);
  group.updateMatrixWorld(true);
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 20);
  camera.position.set(0, 8, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const surfaces = [
    { mesh, part },
    { mesh: cap, part, cutCap: true },
  ];
  try {
    const cut = pickMeasurementSurface(camera, new Vector2(), surfaces, 'cut', undefined, 0.3);
    assert.equal(cut?.part.measurementId, 'wall');
    assert.equal(cut?.point.y, 0.3);
    assert.equal(pickMeasurementSurface(camera, new Vector2(), surfaces, 'full')?.point.y, 2.7);
    cap.position.y = 2.398;
    assert.equal(
      pickMeasurementSurface(camera, new Vector2(), surfaces, 'cut', undefined, 2.4)?.point.y,
      2.4,
    );
    assert.equal(
      pickMeasurementSurface(camera, new Vector2(), [{ mesh, part }], 'cut', undefined, 2.4),
      null,
    );
    group.visible = false;
    assert.equal(pickMeasurementSurface(camera, new Vector2(), surfaces, 'cut'), null);
    group.visible = true;
    mesh.visible = false;
    cap.visible = false;
    assert.equal(pickMeasurementSurface(camera, new Vector2(), surfaces, 'full'), null);
  } finally {
    geometry.dispose();
    material.dispose();
  }
});

test('isPickedPointVisible drops points invalidated by auto-cut hiding or clipping', () => {
  const geometry = new BoxGeometry(1, 1, 1);
  const standingPlane = new Plane(new Vector3(0, -1, 0), UNCLIPPED_CUT_HEIGHT);
  const cutPlane = new Plane(new Vector3(0, -1, 0), AUTO_CUT_HEIGHT);
  const wallMaterial = new MeshStandardMaterial({ clippingPlanes: [standingPlane] });
  const cabinetMaterial = new MeshStandardMaterial({ clippingPlanes: [standingPlane] });
  const capMaterial = new MeshStandardMaterial();
  const wallPart: ModelPart = {
    name: 'wall',
    shape: 'box',
    pos: [0, 1.35, 0],
    size: [2, 2.7, 0.2],
    rot: 0,
    mat: 'wall',
    group: 'walls',
    measurementId: 'wall',
  };
  const cabinetPart: ModelPart = {
    name: 'cabinet',
    shape: 'box',
    pos: [0, 1.8, 0],
    size: [1, 0.8, 0.4],
    rot: 0,
    mat: 'wood',
    group: 'furniture',
    measurementId: 'kitchen-upper-1',
  };
  const wallMesh = new Mesh(geometry, wallMaterial);
  const cabinetMesh = new Mesh(geometry, cabinetMaterial);
  const capMesh = new Mesh(geometry, capMaterial);
  capMesh.userData = { group: 'walls', sourceIndex: 0, cutHeight: AUTO_CUT_HEIGHT };

  try {
    const highWallPoint = {
      mesh: wallMesh,
      part: wallPart,
      coord: [0, 2.0, 0] as [number, number, number],
    };
    const lowWallPoint = {
      mesh: wallMesh,
      part: wallPart,
      coord: [0, 0.15, 0] as [number, number, number],
    };
    const cabinetPoint = {
      mesh: cabinetMesh,
      part: cabinetPart,
      coord: [0, 1.8, 0] as [number, number, number],
    };
    const capPoint = {
      mesh: capMesh,
      part: wallPart,
      cutCap: true,
      coord: [0, AUTO_CUT_HEIGHT, 0] as [number, number, number],
    };

    assert.equal(isPickedPointVisible(highWallPoint, 'auto'), true);
    wallMaterial.clippingPlanes = [cutPlane];
    assert.equal(isPickedPointVisible(highWallPoint, 'auto'), false);
    assert.equal(isPickedPointVisible(lowWallPoint, 'auto'), true);

    assert.equal(isPickedPointVisible(cabinetPoint, 'auto'), true);
    cabinetMesh.visible = false;
    assert.equal(isPickedPointVisible(cabinetPoint, 'auto'), false);

    assert.equal(isPickedPointVisible(capPoint, 'auto', undefined, [capMesh]), true);
    assert.equal(isPickedPointVisible(capPoint, 'auto', undefined, []), false);
    capMesh.visible = false;
    assert.equal(isPickedPointVisible(capPoint, 'auto', undefined, [capMesh]), false);
    capMesh.visible = true;
    assert.equal(isPickedPointVisible(capPoint, 'full', undefined, [capMesh]), false);
  } finally {
    geometry.dispose();
    wallMaterial.dispose();
    cabinetMaterial.dispose();
    capMaterial.dispose();
  }
});
