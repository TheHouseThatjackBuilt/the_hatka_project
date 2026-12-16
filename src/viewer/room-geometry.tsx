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
    if (part.name === 'Bath basin base') {
      // Revolve the vessel section, then square its footprint with a superellipse.
      const profile = [
        [0, 0],
        [0.79, 0],
        [0.88, 0.01],
        [0.93, 0.04],
        [0.972, 0.11],
        [0.994, 0.23],
        [1, 0.52],
        [1, 0.96],
        [0.995, 0.995],
        [0.985, 1],
        [0.965, 1],
        [0.95, 0.958],
        [0.943, 0.46],
        [0.915, 0.34],
        [0.847, 0.26],
        [0.6, 0.235],
        [0, 0.235],
      ] as const;
      const bowl = new THREE.LatheGeometry(
        profile.map(([r, y]) => new THREE.Vector2(r, y)),
        128,
      );
      const positions = bowl.attributes.position!;
      for (let i = 0; i < positions.count; i++) {
        const u = positions.getX(i),
          v = positions.getZ(i);
        const factor = Math.hypot(u, v) / (Math.pow(u ** 10 + v ** 10, 0.1) || 1);
        positions.setXYZ(
          i,
          u * factor * 0.5,
          positions.getY(i) * (0.134 / h) - 0.5,
          v * factor * 0.5,
        );
      }
      bowl.computeVertexNormals();
      this.copy(bowl);
      bowl.dispose();
      return;
    }
    if (part.name.endsWith(' paper roll')) {
      const roll = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
      roll.rotateZ(Math.PI / 2);
      this.copy(roll);
      roll.dispose();
      return;
    }
    if (part.name.endsWith(' hose')) {
      const tube = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-w * 0.42, h * 0.49, -d * 0.4),
          new THREE.Vector3(-w * 0.43, -h * 0.21, d * 0.18),
          new THREE.Vector3(0, -h * 0.48, d * 0.39),
          new THREE.Vector3(w * 0.43, -h * 0.23, d * 0.16),
          new THREE.Vector3(w * 0.42, h * 0.49, -d * 0.21),
        ]),
        32,
        0.006,
        8,
        false,
      );
      tube.scale(1 / w, 1 / h, 1 / d);
      this.copy(tube);
      tube.dispose();
      return;
    }
    if (part.name === 'Bathroom 1 concealed door leaf') {
      const panel = new THREE.Shape();
      panel.moveTo(-d / 2, -h / 2);
      panel.lineTo(d / 2, -h / 2);
      panel.lineTo(d / 2, h / 2);
      panel.lineTo(-d / 2, h / 2);
      panel.closePath();
      const hole = new THREE.Path();
      hole.absarc(-0.115, -h / 2 + 0.205, 0.119, 0, Math.PI * 2, true);
      panel.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(panel, {
        depth: w,
        bevelEnabled: false,
        curveSegments: 28,
      });
      geo.translate(0, 0, -w / 2);
      geo.rotateY(Math.PI / 2);
      geo.scale(1 / w, 1 / h, 1 / d);
      this.copy(geo);
      geo.dispose();
      return;
    }
    if (part.name.startsWith('Bath mirror') || / WC (seat|lid)$/.test(part.name)) {
      const mirror = part.name.startsWith('Bath mirror');
      const width = mirror ? d : w,
        height = mirror ? h : d,
        depth = mirror ? w : h;
      const r = mirror ? 0.118 : 0.152;
      const shape = new THREE.Shape();
      shape.moveTo(r, 0);
      shape.lineTo(width - r, 0);
      shape.quadraticCurveTo(width, 0, width, r);
      shape.lineTo(width, height - r);
      shape.quadraticCurveTo(width, height, width - r, height);
      shape.lineTo(r, height);
      shape.quadraticCurveTo(0, height, 0, height - r);
      shape.lineTo(0, r);
      shape.quadraticCurveTo(0, 0, r, 0);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: false,
        curveSegments: 12,
      });
      geo.translate(-width / 2, -height / 2, -depth / 2);
      if (mirror) geo.rotateY(Math.PI / 2);
      else geo.rotateX(Math.PI / 2);
      geo.scale(1 / w, 1 / h, 1 / d);
      this.copy(geo);
      geo.dispose();
      return;
    }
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
    const radius =
      part.mat === 'bath_block'
        ? 0.013
        : part.mat === 'bath_linen'
          ? 0.033
          : chair
            ? 0.038
            : part.name.startsWith('Lounge AC')
              ? 0.023
              : 0.007;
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
    part.name === 'Bathroom 1 concealed door leaf' ||
    part.name.startsWith('Bath mirror') ||
    / WC (seat|lid)$/.test(part.name) ||
    part.mat === 'bath_linen' ||
    part.mat === 'bath_block' ||
    (part.name.startsWith('Bath basin ') && part.shape === 'box') ||
    part.name.endsWith(' hose') ||
    part.name.endsWith(' paper roll') ||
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
