import * as THREE from 'three';

import { GREEN_TILE_GROUT_COLOR } from '../model/finish-presets.ts';

type KitchenSurfaceKind = 'wood' | 'tile';

type KitchenSurfaceHooks = {
  onBeforeCompile: THREE.MeshStandardMaterial['onBeforeCompile'];
  customProgramCacheKey: () => string;
  setLed?: (lightHeight?: number) => void;
};

const WOOD_VERTEX = /* glsl */ `
varying vec3 vKitchenWorld;
varying float vKitchenAlong;
varying float vKitchenAcross;
`;

const WOOD_FRAGMENT = /* glsl */ `
varying vec3 vKitchenWorld;
varying float vKitchenAlong;
varying float vKitchenAcross;

float kitchenHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float kitchenNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = smoothstep(0.0, 1.0, fract(p));
  float a = kitchenHash21(i);
  float b = kitchenHash21(i + vec2(1.0, 0.0));
  float c = kitchenHash21(i + vec2(0.0, 1.0));
  float d = kitchenHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

const TILE_FRAGMENT = /* glsl */ `
varying vec3 vKitchenWorld;
varying float vKitchenAlong;
varying float vKitchenAcross;
uniform vec2 kitchenTileSize;
uniform vec3 kitchenGroutColor;
uniform float kitchenLedHeight;
uniform float kitchenLedStrength;

float kitchenHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float kitchenNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = smoothstep(0.0, 1.0, fract(p));
  float a = kitchenHash21(i);
  float b = kitchenHash21(i + vec2(1.0, 0.0));
  float c = kitchenHash21(i + vec2(0.0, 1.0));
  float d = kitchenHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

export function kitchenSurfaceShader(
  kind: KitchenSurfaceKind,
  tileSize: readonly [number, number] = [0.1, 0.2],
  lightHeight?: number,
): KitchenSurfaceHooks {
  const width = Math.max(tileSize[0], 0.001);
  const height = Math.max(tileSize[1], 0.001);
  const grout = new THREE.Color(GREEN_TILE_GROUT_COLOR);
  const cacheKey = `kitchen-surface:v6:${kind}:${width}:${height}`;
  const tileUniforms =
    kind === 'tile'
      ? {
          kitchenTileSize: { value: new THREE.Vector2(width, height) },
          kitchenGroutColor: { value: grout },
          kitchenLedHeight: { value: lightHeight ?? 0 },
          kitchenLedStrength: { value: lightHeight === undefined ? 0 : 0.1 },
        }
      : undefined;

  return {
    setLed:
      tileUniforms &&
      ((nextHeight?: number) => {
        tileUniforms.kitchenLedHeight.value = nextHeight ?? 0;
        tileUniforms.kitchenLedStrength.value = nextHeight === undefined ? 0 : 0.1;
      }),
    onBeforeCompile(shader) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>\n${WOOD_VERTEX}`,
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 kitchenWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vec3 kitchenNormalAxis = normalize(mat3(modelMatrix) * normal);
        vKitchenWorld = kitchenWorldPosition;
        vKitchenAlong = abs(kitchenNormalAxis.x) > 0.5 ? kitchenWorldPosition.z : kitchenWorldPosition.x;
        vKitchenAcross = abs(kitchenNormalAxis.y) > 0.5 ? kitchenWorldPosition.z : kitchenWorldPosition.y;`,
      );

      const fragmentPrelude = kind === 'tile' ? TILE_FRAGMENT : WOOD_FRAGMENT;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>\n${fragmentPrelude}`,
      );

      if (kind === 'wood') {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float kitchenWoodBroad = kitchenNoise(vec2(vKitchenAlong * 7.5, vKitchenWorld.y * 0.65));
          float kitchenWoodFine = kitchenNoise(vec2(vKitchenAlong * 170.0 + 2.0 * sin(vKitchenWorld.y * 2.0), vKitchenWorld.y * 1.3));
          float kitchenWoodWave = 0.5 + 0.5 * sin(vKitchenAlong * 700.0 + kitchenWoodBroad * 8.0 + sin(vKitchenWorld.y * 3.0));
          float kitchenWoodDetail = 1.0 - smoothstep(0.4, 1.5, fwidth(vKitchenAlong) * 170.0);
          float kitchenWoodGrain = mix(0.5, mix(kitchenWoodFine, kitchenWoodWave, 0.2), kitchenWoodDetail);
          diffuseColor.rgb *= clamp(0.78 + kitchenWoodGrain * 0.25 + kitchenWoodBroad * 0.15, 0.78, 1.18);`,
        );
      } else {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 kitchenTilePitch = kitchenTileSize + vec2(0.002);
          vec2 kitchenTileCoord = vec2(vKitchenAlong, vKitchenAcross) / kitchenTilePitch;
          vec2 kitchenTileCell = floor(kitchenTileCoord);
          vec2 kitchenTileLocal = fract(kitchenTileCoord) * kitchenTilePitch;
          vec2 kitchenTileEdge = min(kitchenTileLocal, kitchenTileSize - kitchenTileLocal);
          float kitchenTileAa = max(max(fwidth(vKitchenAlong), fwidth(vKitchenAcross)), 0.0001);
          float kitchenTileMask = smoothstep(-kitchenTileAa, kitchenTileAa, min(kitchenTileEdge.x, kitchenTileEdge.y));
          float kitchenTileVariation = 0.83 + kitchenHash21(kitchenTileCell) * 0.26 + 0.095*kitchenNoise(vKitchenWorld.xy*48.0);
          diffuseColor.rgb = mix(kitchenGroutColor, diffuseColor.rgb * kitchenTileVariation, kitchenTileMask);`,
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(0.8, 0.17+0.12*kitchenNoise(vKitchenWorld.xy*42.0), kitchenTileMask);`,
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec2 rippleUV=vec2(vKitchenAlong,vKitchenAcross);
          vec2 ripple=vec2(kitchenNoise(rippleUV*36.),kitchenNoise(rippleUV*58.+22.))-.5;
          vec2 bevel=(smoothstep(vec2(.0),vec2(.007),kitchenTileLocal)-smoothstep(vec2(.0),vec2(.007),kitchenTileSize-kitchenTileLocal));
          normal=normalize(normal+vec3(ripple*.17+bevel*.24,0.)*kitchenTileMask);`,
        );
        Object.assign(shader.uniforms, tileUniforms);
        // A continuous indirect wash approximates the long LED strip without animated effects.
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1.0, 0.48, 0.12) * kitchenLedStrength * exp(-max(kitchenLedHeight - vKitchenWorld.y, 0.0) / 0.12) * kitchenTileMask;`,
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          reflectedLight.directSpecular *= mix(1.0, 0.25, step(0.001, kitchenLedStrength));`,
        );
      }
    },
    customProgramCacheKey: () => cacheKey,
  };
}
