import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ApartmentMesh, ViewerOptions } from './types.ts';
import { isWorldVisible } from './measurement-picking.ts';
import { effectiveCutHeight, UNCLIPPED_CUT_HEIGHT } from './cut-height.ts';

// Borrow the displayed geometry, including the detailed sofa and instanced
// objects' picking proxies. The overlay never enters the picking or shadow lists.
function highlight(parent: THREE.Group, selected: boolean) {
  const color = selected ? 0x60dcbd : 0x9ed4ff;
  const fill = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: selected ? 0.095 : 0.21,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetUnits: -2,
    polygonOffsetFactor: -1,
    toneMapped: false,
  });
  const bounds = new THREE.Box3();
  const outline = new THREE.Box3Helper(bounds, new THREE.Color(color));
  if (!Array.isArray(outline.material)) {
    outline.material.depthWrite = false;
    outline.material.toneMapped = false;
  }
  const container = new THREE.Group();
  container.name = selected ? 'editor-selection' : 'editor-hover';
  parent.add(container);
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  let lastKey: string | undefined;
  function update(
    id: string | null,
    meshes: ApartmentMesh[],
    caps: THREE.Mesh[],
    options: ViewerOptions,
  ) {
    let autoClip: number | undefined;
    let visibleMask = '';
    if (id) {
      for (let i = 0; i < meshes.length; i++) {
        const mesh = meshes[i];
        if (mesh?.userData.measurementId !== id || !isWorldVisible(mesh)) continue;
        const cap = caps[i];
        const hasCap = !!cap && isWorldVisible(cap);
        visibleMask += `${i}${hasCap ? 'c' : ','};`;
        if ((options.mode === 'auto' || options.mode === 'low') && !Array.isArray(mesh.material)) {
          const constant = mesh.material.clippingPlanes?.[0]?.constant;
          if (constant !== undefined && constant < UNCLIPPED_CUT_HEIGHT - 1) {
            autoClip = autoClip === undefined ? constant : Math.min(autoClip, constant);
          }
        }
      }
    }
    const cut =
      options.mode === 'auto' || options.mode === 'low'
        ? autoClip
        : options.mode === 'full'
          ? undefined
          : effectiveCutHeight(options.mode, options.cutHeight);
    const key = `${id ?? ''}:${cut ?? 'full'}:${visibleMask}`;
    if (lastKey === key) return;
    lastKey = key;
    container.clear();
    if (!id || !visibleMask) return;
    if (cut !== undefined) {
      plane.constant = cut;
      fill.clippingPlanes = [plane];
    } else {
      fill.clippingPlanes = [];
    }
    bounds.makeEmpty();
    function include(mesh: THREE.Mesh) {
      if (!isWorldVisible(mesh)) return;
      mesh.updateWorldMatrix(true, false);
      const copy = new THREE.Mesh(mesh.geometry, fill);
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(mesh.matrixWorld);
      copy.renderOrder = 2;
      container.add(copy);
      bounds.expandByObject(mesh);
    }
    meshes.forEach((mesh, i) => {
      if (mesh.userData.measurementId !== id || !isWorldVisible(mesh)) return;
      include(mesh);
      const cap = caps[i];
      if (cap) include(cap);
    });
    if (!bounds.isEmpty()) {
      if (cut !== undefined) bounds.max.y = Math.min(bounds.max.y, cut);
      bounds.expandByScalar(0.012);
      container.add(outline);
    }
  }
  return {
    update,
    dispose() {
      parent.remove(container);
      container.clear();
      outline.dispose();
      fill.dispose();
    },
  };
}

export function ObjectHighlight({
  meshes,
  caps,
  options,
  hovered,
}: {
  meshes: ApartmentMesh[];
  caps: THREE.Mesh[];
  options: ViewerOptions;
  hovered: () => string | null;
}) {
  const group = useRef<THREE.Group>(null);
  const layers = useRef<ReturnType<typeof highlight>[]>([]);
  useLayoutEffect(() => {
    if (!group.current) return;
    const current = [highlight(group.current, true), highlight(group.current, false)];
    layers.current = current;
    return () => {
      current.forEach((layer) => layer.dispose());
      layers.current = [];
    };
  }, [
    options.mode,
    options.furnitureVisible,
    options.cutHeight,
    options.editor?.hidden,
    options.editor?.colors,
    options.kitchenHeight,
  ]);
  useFrame(() => {
    const id = options.editor?.selected ?? null;
    const hover = hovered();
    layers.current[0]?.update(id, meshes, caps, options);
    layers.current[1]?.update(hover === id ? null : hover, meshes, caps, options);
  });
  return <group ref={group} name="editor-highlights" />;
}
