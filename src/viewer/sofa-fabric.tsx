import React from 'react';
import { extend } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { finishes, type Upholstery } from '../model/sofa.ts';

// Unit geometry for PartMesh. Compress the sampling grid towards the seams,
// shape it in metres, then normalise to the logical box for picking and fit.
export class SoftGeometry extends THREE.BufferGeometry {
  constructor(part: Upholstery, overview = false) {
    super();
    const [w, h, d] = part.size;
    const pillow = part.profile === 'pillow',
      roll = part.profile === 'bolster';
    const grid = overview ? (pillow ? 8 : 6) : pillow ? 18 : 12;
    const box = new THREE.BoxGeometry(1, 1, 1, grid, grid, grid);
    const attr = box.getAttribute('position');
    const half = new THREE.Vector3(w / 2, h / 2, d / 2);
    const radius = roll ? 0 : Math.min(pillow ? 0.035 : 0.048, Math.min(w, h, d) / 3);
    const limit = half.clone().addScalar(-radius);
    const p = new THREE.Vector3(),
      core = new THREE.Vector3(),
      delta = new THREE.Vector3();
    for (let i = 0; i < attr.count; i++) {
      p.fromBufferAttribute(attr, i);
      const x = Math.sin(Math.PI * p.x),
        y = Math.sin(Math.PI * p.y),
        z = Math.sin(Math.PI * p.z);
      p.set(x, y, z).multiply(half);
      core.set(
        THREE.MathUtils.clamp(p.x, -limit.x, limit.x),
        THREE.MathUtils.clamp(p.y, -limit.y, limit.y),
        THREE.MathUtils.clamp(p.z, -limit.z, limit.z),
      );
      delta.copy(p).sub(core).normalize();
      p.copy(core).addScaledVector(delta, radius);
      if (roll) {
        p.set(x * Math.sqrt(1 - (y * y) / 2), y * Math.sqrt(1 - (x * x) / 2), z);
        p.x *= 1 - 0.085 * Math.pow(z, 12);
        p.y *= 1 - 0.085 * Math.pow(z, 12);
        p.multiply(half);
      } else if (pillow) {
        const u = x;
        // A gathered edge and four projecting corners around a fuller centre.
        p.z *= 0.16 + 0.84 * Math.sqrt(Math.max(0, (1 - u * u) * (1 - y * y)));
        p.z -= 0.034 * y + 0.006 * Math.sin(16 * u + 3 * y) * y * y;
        p.y *= 0.91 + 0.09 * u * u;
        p.y += 0.008 * Math.sin(u * 4 + part.pos[0] * 9) * y * y;
        p.x *= 0.94 + 0.06 * y * y;
        p.x += part.finish === 'studyOlive' ? y * 0.036 : Math.sin(part.pos[0] * 15) * y * 0.01;
      } else {
        const seat = part.profile === 'seat';
        const crown = (1 - x * x) * (1 - z * z);
        p.y +=
          Math.max(0, y) *
          ((seat ? 0.031 : 0.017) * crown +
            0.003 * Math.cos(8 * x + part.pos[0] * 8) * (1 - z * z));
        // Shallow folds along the edges of the seat and the upholstered back.
        const fold = Math.sin(x * 16 + z * 2 + part.pos[0] * 12) * 0.0028;
        p.y += fold * Math.max(0, y) * z * z;
        p.z += (0.012 + fold) * z * (1 - y * y) * (1 - x * x);
        p.x += 0.006 * x * (1 - z * z) * (1 - y * y);
      }
      attr.setXYZ(i, p.x, p.y, p.z);
    }
    box.deleteAttribute('normal');
    box.deleteAttribute('uv');
    const smooth = mergeVertices(box, 1e-5);
    smooth.computeBoundingBox();
    const bounds = smooth.boundingBox!;
    const center = bounds.getCenter(new THREE.Vector3()),
      size = bounds.getSize(new THREE.Vector3());
    smooth.translate(-center.x, -center.y, -center.z);
    smooth.scale(1 / size.x, 1 / size.y, 1 / size.z);
    smooth.computeVertexNormals();
    this.copy(smooth);
    smooth.dispose();
    box.dispose();
  }
}
const SoftMesh = extend(SoftGeometry);

const vertex = 'varying vec3 vSofa;\n';
const fabric = `
  vec3 q = vSofa;
  vec2 uv = vec2(q.x + q.z*.65,q.y-q.z);
  uv.x += .002*sin(23.*q.y+q.x*34.);
  vec2 f = uv*vec2(136.,88.);
  vec2 weave = sin(f*6.28318) * (1.-smoothstep(vec2(.12),vec2(.55),fwidth(f)));
  float noise = fract(sin(dot(floor(uv*205.),vec2(12.9898,78.233))) * 43758.5453)-.5;
  float visible = 1.-smoothstep(.5,2.1,length(fwidth(uv))*205.);
  vec2 fleck = floor(uv*83.);
  float yarn = fract(sin(dot(fleck,vec2(4.339,17.221)))*4153.)-.5;
  float grain = 1.+dot(weave,vec2(.084)) + noise*.39*visible + .19*yarn*(1.-smoothstep(.45,1.3,length(fwidth(uv))*83.));
  float shade = 1.;
  #ifdef STRIPE
    float band = q.x * 17.0 + .14 * sin(5.0*q.y) + .42*q.z;
    float aa = max(fwidth(band), .001);
    float line = 1.-smoothstep(.07-aa*.5,.07+aa*.5,abs(fract(band)-.5));
    grain *= mix(1.-.91*line,.87,smoothstep(.22,.6,aa));
  #endif
  #ifdef MODULE
    float edge = 1. - max(abs(q.x),abs(q.z))*2.;
    shade *= .62 + .38*smoothstep(0.,.13,edge + .12*(1.-abs(q.y)*2.));
    shade *= .54 + .46*smoothstep(-.5,-.26,q.y);
  #endif
  #ifdef SEAT
    shade *= .36+.64*smoothstep(-.41,-.11,q.z);
    #ifdef LEFT_SEAT
      shade *= .32+.68*smoothstep(-.46,-.26,q.x);
    #endif
  #endif
  #ifdef PILLOW
    shade *= .59+.41*smoothstep(-.5,-.21,q.y);
  #endif
  diffuseColor.rgb *= grain*shade;
`;
function weave(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader =
    vertex +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vSofa = position;',
    );
  shader.fragmentShader =
    vertex +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n' + fabric,
    );
}
export function Cloth({
  part,
  tint,
  environment,
  overview,
}: {
  part: Upholstery;
  tint?: string;
  environment: number;
  overview: boolean;
}) {
  const cushion = part.profile === 'pillow' || part.profile === 'bolster';
  const color = tint ?? finishes[part.finish][1];
  return (
    <React.Fragment>
      <SoftMesh args={[part, overview]} attach="geometry" />
      <meshStandardMaterial
        color={color}
        roughness={0.92}
        envMapIntensity={environment}
        defines={{
          ...(part.finish === 'studyStripe' ? { STRIPE: 1 } : {}),
          ...(cushion ? { PILLOW: 1 } : { MODULE: 1 }),
          ...(part.profile === 'seat'
            ? { SEAT: 1, ...(part.pos[0] < 1 ? { LEFT_SEAT: 1 } : {}) }
            : {}),
        }}
        onBeforeCompile={weave}
        customProgramCacheKey={() => 'sofa-cloth'}
      />
    </React.Fragment>
  );
}
