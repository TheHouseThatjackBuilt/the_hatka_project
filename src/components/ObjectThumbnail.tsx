import { memo, useMemo } from 'react';
import type { ModelPart } from '../model/types.ts';

export interface ObjectThumbnailProps {
  parts: readonly ModelPart[];
  colors: Readonly<Record<string, string>>;
}

type Point = [number, number];
const shade = (hex: string, k: number) =>
  'rgb(' +
  [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).join(',') +
  ')';
const path = (points: Point[]) => 'M' + points.map((p) => p.join(',')).join('L') + 'Z';

// Project the coloured primitives once per thumbnail. No second WebGL context.
function project(parts: readonly ModelPart[], colors: Readonly<Record<string, string>>) {
  const faces: { d: string; fill: string; depth: number }[] = [];
  const xs: number[] = [],
    ys: number[] = [];
  const side = parts[0]?.rot ?? 0;
  // Rotate a chair or cabinet towards the viewer. Keep the world axes for mixed assemblies.
  const angle = (Math.abs(side) > 1.5 ? side : 0) + 0.53;
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  for (const part of parts) {
    const [x, y, z] = part.pos;
    const X = x * cos - z * sin,
      Z = x * sin + z * cos;
    const a = part.rot - angle,
      c = Math.cos(a),
      s = Math.sin(a);
    const [w, h, d] = part.size.map((n) => n / 2) as [number, number, number];
    const pixel = (u: number, v: number, t: number): Point => {
      const px = X + c * u + s * t,
        py = -(y + v) * 0.9 + (Z - s * u + c * t) * 0.435;
      xs.push(px);
      ys.push(py);
      return [px, py];
    };
    const color = colors[part.mat] ?? '#ada697';
    const face = (points: Point[], k: number, depth: number) =>
      faces.push({ d: path(points), fill: shade(color, k), depth: Z + 0.5 * y + depth });
    const ring = (level: number, factor: number) =>
      Array.from({ length: 20 }, (_, i) =>
        pixel(
          w * factor * Math.cos((i * Math.PI) / 10),
          level,
          d * factor * Math.sin((i * Math.PI) / 10),
        ),
      );
    if (part.shape === 'box') {
      const u = s > 0 ? -w : w,
        t = c > 0 ? d : -d;
      face([pixel(u, h, t), pixel(-u, h, t), pixel(-u, -h, t), pixel(u, -h, t)], 0.87, c * t);
      face([pixel(u, h, t), pixel(u, h, -t), pixel(u, -h, -t), pixel(u, -h, t)], 0.66, -s * u);
      face(
        [pixel(u, h, t), pixel(u, h, -t), pixel(-u, h, -t), pixel(-u, h, t)],
        1.08,
        h * 0.5 + 0.002,
      );
    } else if (part.shape === 'cylinder') {
      const r = ring(h, 1),
        b = ring(-h, 1);
      const closest = r.reduce((max, p, i) => (p[1] > r[max]![1] ? i : max), 0);
      const indices = Array.from({ length: 11 }, (_, i) => (i + closest + 15) % 20);
      face([...indices.map((i) => r[i]!), ...indices.reverse().map((i) => b[i]!)], 0.74, 0);
      face(r, 1.08, h * 0.5 + 0.002);
    } else {
      // Orthographic silhouette of a rotated ellipsoid.
      const rx = Math.hypot(w * c, d * s),
        skew = ((d * d - w * w) * s * c * 0.435) / rx;
      const ry = Math.sqrt(
        Math.max(0, (h * 0.9) ** 2 + 0.435 ** 2 * ((s * w) ** 2 + (c * d) ** 2) - skew ** 2),
      );
      const [cx, cy] = pixel(0, 0, 0);
      const ellipse = Array.from({ length: 20 }, (_, i): Point => {
        const a = (i * Math.PI) / 10;
        const px = cx + rx * Math.cos(a),
          py = cy + skew * Math.cos(a) + ry * Math.sin(a);
        xs.push(px);
        ys.push(py);
        return [px, py];
      });
      face(ellipse, 0.98, 0);
    }
  }
  if (!faces.length) return null;
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const pad = Math.max(w, h) * 0.08;
  return {
    box: [x - pad, y - pad, w + 2 * pad, h + 2 * pad].join(' '),
    faces: faces.sort((a, b) => a.depth - b.depth),
  };
}
export const ObjectThumbnail = memo(function ObjectThumbnail({
  parts,
  colors,
}: ObjectThumbnailProps) {
  const data = useMemo(() => project(parts, colors), [parts, colors]);
  return (
    data && (
      <svg viewBox={data.box} width="100%" height="100%" aria-hidden="true" focusable="false">
        {data.faces.map(({ d, fill }, i) => (
          <path
            key={i}
            d={d}
            fill={fill}
            stroke={fill}
            strokeWidth=".35"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    )
  );
});
