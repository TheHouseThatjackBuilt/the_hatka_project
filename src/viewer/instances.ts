import { Group, InstancedMesh, type Mesh } from 'three';
import type { ApartmentMesh } from './types.ts';
import { isWorldVisible, PICK_LAYER } from './measurement-picking.ts';

// The camera sees layer 0. Keep the individual meshes available to the raycaster,
// fit and contact-shadow baker without drawing those meshes a second time.
export function batchPrimitives(
  parent: Group,
  meshes: ApartmentMesh[],
  caps?: Mesh[],
  moving?: (index: number) => boolean,
) {
  const groups = new Map<string, Mesh[]>();
  function collect(key: string, mesh: Mesh) {
    const members = groups.get(key);
    if (members) members.push(mesh);
    else groups.set(key, [mesh]);
  }
  meshes.forEach((mesh, i) => {
    if (moving?.(i)) return;
    const part = mesh.userData;
    if (
      !isWorldVisible(mesh) ||
      mesh.material.transparent ||
      part.group === 'floor' ||
      part.group === 'ceiling' ||
      part.measurementId === 'sofa' ||
      part.mat === 'leaf' ||
      part.mat === 'leaf_dark' ||
      part.name === 'Dining vase spray' ||
      part.name === 'Bath basin base' ||
      part.name === 'Ensuite cupboard picture' ||
      part.name === 'Ensuite fittings rain head' ||
      part.mat === 'green_tile' ||
      part.mat === 'projection' ||
      part.name === 'Coffee decor checkerboard' ||
      part.name === 'Console decor calendar page' ||
      part.mat === 'kitchen_wood'
    )
      return;
    // A clipped and an unclipped material can have the same palette ID; batch per clipping plane constant.
    const clip = mesh.material.clippingPlanes?.[0]?.constant ?? 'whole';
    collect(
      [
        part.group,
        mesh.geometry.id,
        part.mat,
        mesh.material.color.getHexString(),
        clip,
        mesh.castShadow,
      ].join('/'),
      mesh,
    );
  });
  caps?.forEach((mesh, i) => {
    if (moving?.(i)) return;
    if (isWorldVisible(mesh) && !Array.isArray(mesh.material) && !mesh.material.transparent)
      collect('cap/' + mesh.material.id, mesh);
  });
  const instances: InstancedMesh[] = [];
  const layers = new Map<Mesh, number>();
  for (const [key, items] of groups) {
    if (items.length < 3) continue;
    const first = items[0]!;
    const batch = new InstancedMesh(first.geometry, first.material, items.length);
    batch.name = 'instances/' + key;
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    items.forEach((mesh, index) => {
      // All apartment groups share the same world axes and origin.
      mesh.updateMatrix();
      batch.setMatrixAt(index, mesh.matrix);
      layers.set(mesh, mesh.layers.mask);
      mesh.layers.set(PICK_LAYER);
    });
    parent.add(batch);
    instances.push(batch);
  }
  return () => {
    for (const [mesh, mask] of layers) mesh.layers.mask = mask;
    for (const batch of instances) {
      parent.remove(batch);
      // The material and geometry are borrowed. Dispose only the instance buffers.
      batch.dispose();
    }
  };
}
