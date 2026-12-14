import React from 'react';
import { extend } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ModelPart } from '../model/types.ts';

// Presentation meshes stay inside the exported primitive's measurement envelope.
class TrimmedGeometry extends THREE.BufferGeometry {
  constructor(part: ModelPart) {
    super();
    const [w, h, d] = part.size;
    if (part.name === 'Dining shelf cup handle') {
      const ring = new THREE.TorusGeometry(0.36, 0.14, 8, 18);
      ring.scale(1, 1, 1 / 0.28);
      this.copy(ring);
      ring.dispose();
      return;
    }
    if (part.name.startsWith('Dining chair ') && part.name.endsWith(' leg')) {
      const leg = new THREE.CylinderGeometry(0.5, 0.32, 1, 16);
      this.copy(leg);
      leg.dispose();
      return;
    }
    if (part.name === 'Console lamp dome') {
      const dome = new THREE.SphereGeometry(0.5, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
      dome.scale(1, 2, 1);
      dome.translate(0, -0.5, 0);
      this.copy(dome);
      dome.dispose();
      return;
    }
    if (
      part.name === 'Living side table D500' ||
      part.name === 'Dining tabletop D900' ||
      (part.name.startsWith('Dining chair ') && part.name.endsWith(' seat'))
    ) {
      const section: THREE.Vector2[] = [];
      for (const [x, y] of [
        [0, 0],
        [0.45, 0],
        [0.483, 0.01],
        [0.495, 0.07],
        [0.5, 0.24],
        [0.5, 0.78],
        [0.494, 0.93],
        [0.485, 0.994],
        [0.476, 1],
        [0, 1],
      ] as const)
        section.push(new THREE.Vector2(x, y - 0.5));
      const top = new THREE.LatheGeometry(section, 64);
      if (part.name.startsWith('Dining chair ')) {
        const a = top.attributes.position!;
        for (let i = 0; i < a.count; i++) {
          const s = (v: number) => Math.sign(v) * Math.pow(Math.abs(v * 2), 0.76) * 0.5;
          a.setXYZ(i, s(a.getX(i)), a.getY(i) * 0.67, s(a.getZ(i)));
        }
        top.computeVertexNormals();
      }
      this.copy(top);
      top.dispose();
      return;
    }
    const chair = part.name.startsWith('Dining chair');
    const radius = chair ? 0.038 : part.name.startsWith('Lounge AC') ? 0.023 : 0.007;
    const rounded = new RoundedBoxGeometry(w, h, d, 3, radius);
    if (chair) {
      const positions = rounded.attributes.position!;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i) / w;
        positions.setZ(i, positions.getZ(i) * 0.45 + (x * x * 4 - 0.5) * d * 0.55);
      }
      rounded.computeVertexNormals();
    }
    rounded.scale(1 / w, 1 / h, 1 / d);
    this.copy(rounded);
    rounded.dispose();
  }
}
const Trimmed = extend(TrimmedGeometry);
export function interiorGeometry(part: ModelPart) {
  if (
    part.name === 'Dining shelf cup handle' ||
    part.name === 'Living side table D500' ||
    part.name === 'Dining tabletop D900' ||
    part.name === 'Console lamp dome' ||
    part.name === 'Lounge AC housing' ||
    part.name === 'Lounge AC front' ||
    (part.name.startsWith('Dining chair ') && / (back|seat|leg)$/.test(part.name)) ||
    part.name === 'Living projector body'
  )
    return (
      <React.Fragment>
        <Trimmed args={[part]} attach="geometry" />
      </React.Fragment>
    );
  return null;
}
