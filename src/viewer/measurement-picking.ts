import { Raycaster, Vector2, type Camera, type Mesh, type Object3D } from 'three';
import type { ModelPart, Vector3Tuple } from '../model/types.ts';
import { AUTO_CUT_HEIGHT } from './cut-height.ts';
import { CUT_HEIGHT, isClipped } from './scene-resources.ts';
import type { ViewMode } from './types.ts';

export const PICK_LAYER = 1;

export interface PickSurface {
  mesh: Mesh;
  part: ModelPart;
  cutCap?: boolean;
}

export interface PickedMeasurementPoint extends PickSurface {
  coord: Vector3Tuple;
}

/**
 * Verifies that a previously picked surface point still lies on a visible,
 * unclipped part (or on an active cut cap at its current cut height).
 */
export function isPickedPointVisible(
  picked: PickedMeasurementPoint,
  mode: ViewMode,
  cutHeight = CUT_HEIGHT,
  activeCaps?: readonly (Mesh | undefined)[],
): boolean {
  const { mesh, part, cutCap, coord } = picked;
  if (!isWorldVisible(mesh) || part.group === 'ceiling') return false;
  if (cutCap) {
    if (mode === 'full') return false;
    if (activeCaps && !activeCaps.includes(mesh)) return false;
    const expectedY =
      mode === 'auto'
        ? ((mesh.userData?.cutHeight as number | undefined) ?? AUTO_CUT_HEIGHT)
        : cutHeight;
    return Math.abs(coord[1] - expectedY) <= 1e-5;
  }
  if (mode === 'auto') {
    const clip = !Array.isArray(mesh.material)
      ? mesh.material.clippingPlanes?.[0]?.constant
      : undefined;
    return clip === undefined || coord[1] <= clip + 1e-5;
  }
  return !(isClipped(part, mode) && coord[1] > cutHeight + 1e-5);
}

export function isWorldVisible(object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

/** Material clipping and Object3D.visible are not applied by three's Raycaster. */
export function pickMeasurementSurface(
  camera: Camera,
  pointer: Vector2,
  surfaces: PickSurface[],
  mode: ViewMode,
  raycaster = new Raycaster(),
  cutHeight = CUT_HEIGHT,
) {
  const candidates = surfaces.filter(
    ({ mesh, part, cutCap }) =>
      isWorldVisible(mesh) && part.group !== 'ceiling' && (!cutCap || mode !== 'full'),
  );
  const byMesh = new Map(candidates.map((surface) => [surface.mesh, surface]));
  for (const { mesh } of candidates) mesh.updateWorldMatrix(true, false);
  raycaster.setFromCamera(pointer, camera);
  const mask = raycaster.layers.mask;
  raycaster.layers.enable(PICK_LAYER);
  let hits;
  try {
    hits = raycaster.intersectObjects(
      candidates.map(({ mesh }) => mesh),
      false,
    );
  } finally {
    raycaster.layers.mask = mask;
  }
  for (const hit of hits) {
    const surface = byMesh.get(hit.object as Mesh)!;
    if (mode === 'auto') {
      const clip = !Array.isArray(surface.mesh.material)
        ? surface.mesh.material.clippingPlanes?.[0]?.constant
        : undefined;
      if (!surface.cutCap && clip !== undefined && hit.point.y > clip + 1e-7) continue;
      const point = hit.point.clone();
      if (surface.cutCap)
        point.y = (surface.mesh.userData?.cutHeight as number | undefined) ?? AUTO_CUT_HEIGHT;
      return { ...surface, point };
    }
    if (!surface.cutCap && isClipped(surface.part, mode) && hit.point.y > cutHeight + 1e-7)
      continue;
    const point = hit.point.clone();
    if (surface.cutCap) point.y = cutHeight;
    return { ...surface, point };
  }
  return null;
}
