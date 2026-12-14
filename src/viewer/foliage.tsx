import React from 'react';
import { extend } from '@react-three/fiber';
import * as THREE from 'three';
import type { ModelPart } from '../model/types.ts';

function seed(text: string) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return () => {
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
  };
}

const colors = {
  leaf: new THREE.Color('#315b3b'),
  light: new THREE.Color('#6e9862'),
  dark: new THREE.Color('#183b29'),
  stem: new THREE.Color('#42613a'),
};

export class FoliageGeometry extends THREE.BufferGeometry {
  constructor(part: ModelPart, overview = false) {
    super();
    const random = seed(part.name);
    const positions: number[] = [],
      vertexColors: number[] = [];
    const hanging =
      part.mat === 'leaf' || part.mat === 'leaf_dark'
        ? part.measurementId === 'living-garden'
        : false;
    const flowers = part.measurementId === 'dining-vase';
    const count = flowers ? 13 : hanging ? 16 : 21;
    function triangle(
      a: THREE.Vector3,
      b: THREE.Vector3,
      c: THREE.Vector3,
      col: THREE.Color,
      shade: number,
    ) {
      positions.push(...a.toArray(), ...b.toArray(), ...c.toArray());
      for (const amount of [shade, 0.84 * shade, shade * 1.12])
        vertexColors.push(col.r * amount, col.g * amount, col.b * amount);
    }
    const burgundy = new THREE.Color('#a13545');
    function shoot(a: THREE.Vector3, b: THREE.Vector3) {
      const s = new THREE.Vector3(0.006, 0, 0.002);
      const c = flowers ? new THREE.Color('#6e3829') : colors.stem;
      triangle(a.clone().sub(s), b.clone().sub(s), b.clone().add(s), c, 1);
      triangle(b.clone().add(s), a.clone().sub(s), a.clone().add(s), c, 1);
    }
    function blade(
      root: THREE.Vector3,
      angle: number,
      length: number,
      width: number,
      drop: number,
      tint: THREE.Color,
    ) {
      const across = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
      const sections = overview ? 3 : 6;
      let l = root,
        r = root,
        m = root;
      for (let j = 1; j <= sections; j++) {
        const t = j / sections,
          bend = Math.sin(t * Math.PI);
        const center = root
          .clone()
          .add(
            new THREE.Vector3(
              Math.cos(angle) * length * t,
              drop * t + bend * length * 0.4,
              Math.sin(angle) * length * t,
            ),
          );
        const edge = center.clone().add(new THREE.Vector3(0, -width * bend * 0.31, 0));
        const left = edge.clone().addScaledVector(across, width * bend);
        const right = edge.clone().addScaledVector(across, -width * bend);
        if (j > 1) {
          triangle(l, m, center, tint, 0.67 + t * 0.38);
          triangle(m, r, center, tint, 0.78 + t * 0.46);
        }
        if (j < sections) {
          triangle(l, center, left, tint, 0.77 + t * 0.38);
          triangle(r, right, center, tint, 0.9 + t * 0.46);
        }
        l = left;
        r = right;
        m = center;
      }
    }
    for (let i = 0; i < (overview ? Math.ceil(count * 0.55) : count); i++) {
      const angle = i * 2.39996 + random() * 0.43;
      const green = colors.dark.clone().lerp(colors.light, random() * 0.74);
      const root = new THREE.Vector3(
        hanging ? -0.39 : 0,
        hanging ? 0.07 : -0.5,
        hanging ? (random() - 0.5) * 0.49 : 0,
      );
      if (flowers) {
        const top = root
          .clone()
          .add(
            new THREE.Vector3(
              Math.cos(angle) * (0.15 + random() * 0.28),
              0.48 + random() * 0.51,
              Math.sin(angle) * 0.34,
            ),
          );
        shoot(root, top);
        for (let j = 0; j < (overview ? 4 : 10); j++) {
          const node = root.clone().lerp(top, 0.52 + random() * 0.47);
          const tip = node
            .clone()
            .add(
              new THREE.Vector3(
                (random() - 0.5) * 0.19,
                0.02 + random() * 0.085,
                (random() - 0.5) * 0.18,
              ),
            );
          shoot(node, tip);
          for (let k = 0; k < 3; k++)
            blade(
              tip,
              angle + k * 2.1,
              0.035 + random() * 0.04,
              0.019,
              0.012 + random() * 0.026,
              burgundy,
            );
        }
      } else if (hanging) {
        const end = new THREE.Vector3(
          0.05 + random() * 0.36,
          0.07 + random() * 0.34 - (i % 3 === 0 ? 0.73 : 0.32),
          Math.sin(angle) * 0.42,
        );
        let last = root;
        const steps = overview ? 3 : 7;
        for (let j = 1; j <= steps; j++) {
          const t = j / steps;
          const node = root.clone().lerp(end, t);
          node.y += 0.23 * Math.sin(t * Math.PI);
          shoot(last, node);
          last = node;
          for (const side of [-1, 1])
            blade(
              node,
              side * (0.7 + random() * 0.91),
              0.13 + random() * 0.135,
              0.031 + random() * 0.046,
              -0.06 - random() * 0.11,
              green,
            );
        }
      } else {
        const base = root
          .clone()
          .add(
            new THREE.Vector3(
              Math.cos(angle) * 0.139,
              random() * 0.51 + 0.1,
              Math.sin(angle) * 0.139,
            ),
          );
        shoot(root, base);
        blade(
          base,
          angle,
          0.21 + random() * 0.27,
          0.059 + random() * 0.072,
          0.03 + random() * 0.27,
          green,
        );
      }
    }
    this.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.setAttribute('color', new THREE.Float32BufferAttribute(vertexColors, 3));
    this.computeVertexNormals();
    this.computeBoundingBox();
    const center = this.boundingBox!.getCenter(new THREE.Vector3());
    const size = this.boundingBox!.getSize(new THREE.Vector3());
    this.translate(-center.x, -center.y, -center.z);
    this.scale(1 / Math.max(size.x, 1e-6), 1 / Math.max(size.y, 1e-6), 1 / Math.max(size.z, 1e-6));
    this.computeVertexNormals();
  }
}

const FoliageMesh = extend(FoliageGeometry);

export function Foliage({
  part,
  overview,
  environment,
  clipping,
}: {
  part: ModelPart;
  overview: boolean;
  environment: number;
  clipping?: THREE.Plane;
}) {
  return (
    <React.Fragment>
      <FoliageMesh args={[part, overview]} attach="geometry" />
      <meshStandardMaterial
        clipShadows
        clippingPlanes={clipping ? [clipping] : []}
        vertexColors
        color="#ffffff"
        roughness={0.82}
        side={THREE.DoubleSide}
        envMapIntensity={environment}
        customProgramCacheKey={() => `foliage:${overview ? 'overview' : 'detail'}`}
      />
    </React.Fragment>
  );
}
