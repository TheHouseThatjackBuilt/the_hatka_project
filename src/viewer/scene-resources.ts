import * as THREE from 'three';
import type { ApartmentModel, ModelPart } from '../model/types.ts';
import {
  AUTO_CUT_HEIGHT,
  DEFAULT_CUT_HEIGHT,
  UNCLIPPED_CUT_HEIGHT,
  isClipped,
} from './cut-height.ts';
import { createDoorGlassRelief } from './door-glass-relief.ts';
import type { ViewMode } from './types.ts';
import type { AutoCutState } from './wall-cut.ts';

export const CUT_HEIGHT = DEFAULT_CUT_HEIGHT;

export { CLIPPED_GROUPS, isClipped } from './cut-height.ts';
export function partEffectiveCut(
  part: ModelPart,
  index: number,
  mode: ViewMode,
  cutHeight: number,
  autoCut?: AutoCutState,
): number | undefined {
  if (mode === 'full') return undefined;
  if (mode === 'auto') return autoCut?.isPartCut(index) ? AUTO_CUT_HEIGHT : undefined;
  return isClipped(part, mode) ? cutHeight : undefined;
}

export interface SceneResources {
  geometries: {
    box: THREE.BoxGeometry;
    cylinder: THREE.CylinderGeometry;
    sphere: THREE.SphereGeometry;
  };
  materials: Record<string, THREE.MeshStandardMaterial>;
  capMaterial: THREE.MeshStandardMaterial;
  clippingPlane: THREE.Plane;
  autoClippingPlane: THREE.Plane;
  standingClippingPlane: THREE.Plane;
  dispose(): void;
}

export function createSceneResources(model: ApartmentModel): SceneResources {
  const materials: Record<string, THREE.MeshStandardMaterial> = {};
  const glassRelief = model.materials.door_glass ? createDoorGlassRelief() : undefined;
  for (const [key, [name, color, opacity]] of Object.entries(model.materials)) {
    materials[key] = new THREE.MeshStandardMaterial({
      name,
      // Viewer presentation only; exported material colors remain unchanged.
      color: key === 'wall' ? '#f2eee8' : color,
      opacity,
      roughness: [
        'chrome',
        'brass',
        'butter',
        'wine',
        'porcelain',
        'olive',
        'bath_mirror',
        'bath_block',
        'bath_flute',
        'bath_square',
        'bath_ivory',
      ].includes(key)
        ? key === 'chrome'
          ? 0.16
          : 0.34
        : key === 'wall'
          ? 0.92
          : key === 'green_tile'
            ? 0.22
            : key === 'kitchen_wood'
              ? 0.72
              : key === 'kitchen_stone'
                ? 0.45
                : key === 'door_glass'
                  ? 0.36
                  : ['glass', 'showerglass', 'mirror', 'black'].includes(key)
                    ? 0.23
                    : 0.85,
      metalness:
        key === 'chrome'
          ? 0.82
          : key === 'brass'
            ? 0.52
            : key === 'kitchen_metal'
              ? 0.7
              : ['dark', 'door_metal'].includes(key)
                ? 0.22
                : 0,
      emissive: key === 'kitchen_light' ? '#ffd89a' : '#000000',
      emissiveIntensity: key === 'kitchen_light' ? 0.8 : 1,
      ...(key === 'door_glass' ? { map: glassRelief, bumpMap: glassRelief, bumpScale: 0.008 } : {}),
      transparent: opacity < 1,
      depthWrite: opacity === 1,
      side: opacity < 1 ? THREE.DoubleSide : THREE.FrontSide,
    });
  }
  const geometries = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 24),
    sphere: new THREE.SphereGeometry(0.5, 20, 12),
  };
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0x9a958b, roughness: 1 });
  const clippingPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), CUT_HEIGHT);
  const autoClippingPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), AUTO_CUT_HEIGHT);
  const standingClippingPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), UNCLIPPED_CUT_HEIGHT);
  let disposed = false;
  return {
    geometries,
    materials,
    capMaterial,
    clippingPlane,
    autoClippingPlane,
    standingClippingPlane,
    dispose() {
      if (disposed) return;
      disposed = true;
      Object.values(geometries).forEach((geometry) => geometry.dispose());
      Object.values(materials).forEach((material) => material.dispose());
      glassRelief?.dispose();
      capMaterial.dispose();
    },
  };
}
