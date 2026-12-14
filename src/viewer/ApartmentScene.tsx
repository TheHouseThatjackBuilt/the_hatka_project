import { useLayoutEffect, useState, useCallback, useRef, useMemo, type ReactNode } from 'react';
import { useThree, type ThreeElements } from '@react-three/fiber';
import * as THREE from 'three';
import type { ApartmentModel, ModelPart } from '../model/types.ts';
import type { ApartmentMesh, ViewerOptions } from './types.ts';
import { PERFORMANCE_PROFILES } from './performance.ts';
import { createSceneResources, isClipped, type SceneResources } from './scene-resources.ts';
import { effectiveCutHeight } from './cut-height.ts';
import { withKitchenHeight } from '../model/kitchen-height.ts';
import { kitchenSurfaceShader } from './kitchen-surface.ts';
import { batchPrimitives } from './instances.ts';
import { hiddenPart, partColor } from './editor.ts';
import { detailVisible, upholstered } from './sofa.ts';
import { interiorGeometry } from './room-geometry.tsx';
import { Foliage } from './foliage.tsx';
import { RoomLight, fixtureBrightness } from './room-light.tsx';
import { dayWindow, nightWindow, projector, roomSurface } from './room-surfaces.ts';
import { Cloth } from './sofa-fabric.tsx';
import {
  coveredFloorSurfaces,
  isCoveredFloor,
  isLegacyFloorJoint,
  createFloorPreviewResources,
  type FloorPreviewResources,
} from './flooring-material.ts';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends ThreeElements {}
  }
}

interface Props {
  model: ApartmentModel;
  /** Optional world-space snapshot. The base model still owns the shared resource pool. */
  presentation?: ApartmentModel;
  options: ViewerOptions;
  meshes: ApartmentMesh[];
  caps?: THREE.Mesh[];
  children?: ReactNode;
}

function PartMesh({
  part,
  originalIndex,
  options,
  meshes,
  resources,
  floor,
  hideFloorJoint,
  showSofa,
}: {
  part: ModelPart;
  originalIndex: number;
  options: ViewerOptions;
  meshes: ApartmentMesh[];
  resources: SceneResources;
  floor?: FloorPreviewResources;
  hideFloorJoint: boolean;
  showSofa: boolean;
}) {
  const register = useCallback(
    (meshRef: ApartmentMesh | null) => {
      if (meshRef) meshes[originalIndex] = meshRef;
      else delete meshes[originalIndex];
    },
    [meshes, originalIndex],
  );
  const material = resources.materials[part.mat];
  if (!material) throw new Error(`Unknown model material: ${part.mat}`);
  const cutHeight = effectiveCutHeight(options.mode, options.cutHeight);
  const ledHeight =
    part.mat === 'green_tile' &&
    !options.editor?.hidden.includes('kitchen-light') &&
    part.name.startsWith('Kitchen backsplash') &&
    (options.mode === 'full' ||
      cutHeight >= Math.round((part.pos[1] + part.size[1] / 2) * 100000) / 100000 - 0.014)
      ? Math.round((part.pos[1] + part.size[1] / 2) * 100000) / 100000
      : undefined;
  const windowView = !!options.interior && /^North window [12] glazing$/.test(part.name);
  const surface = useMemo(() => {
    if (windowView)
      return options.lighting === 'cinema' || options.lighting === 'evening'
        ? nightWindow
        : dayWindow;
    if (part.mat === 'projection') return projector;
    if (part.mat === 'kitchen_wood') return kitchenSurfaceShader('wood');
    if (part.mat === 'green_tile') return kitchenSurfaceShader('tile', part.tileSize, ledHeight);
    return roomSurface(part);
  }, [
    part.name,
    part.mat,
    part.group,
    part.tileSize?.[0],
    part.tileSize?.[1],
    ledHeight,
    windowView,
    options.lighting,
  ]);
  // Avoid clipping coplanar top faces: GPU precision otherwise produces stripes at 2.70 m.
  const clipped =
    isClipped(part, options.mode) && part.pos[1] + part.size[1] / 2 > cutHeight + 1e-7;
  const hiddenWallFurniture =
    clipped && part.group === 'furniture' && part.pos[1] - part.size[1] / 2 >= cutHeight - 1e-7;
  const foliage =
    part.mat === 'leaf' || part.mat === 'leaf_dark' || part.name === 'Dining vase spray';
  const bulb = fixtureBrightness(part.mat, options.lighting);
  const tint = partColor(part, options.editor);
  const adjustedColor = useMemo(() => (tint ? new THREE.Color(tint) : undefined), [tint]);
  const detail = foliage ? (
    <Foliage
      part={part}
      overview={!options.interior}
      environment={PERFORMANCE_PROFILES[options.performanceProfile].environmentIntensity}
      clipping={clipped ? resources.clippingPlane : undefined}
    />
  ) : showSofa && upholstered(part) ? (
    <Cloth
      part={part}
      tint={tint}
      environment={PERFORMANCE_PROFILES[options.performanceProfile].environmentIntensity}
      overview={!options.interior}
    />
  ) : null;
  return (
    <mesh
      key={detail ? 'detail' : windowView ? (options.lighting ?? 'day') : 'primitive'}
      ref={register}
      userData={part}
      name={part.name}
      position={part.pos}
      rotation={[0, part.rot, 0]}
      scale={part.size}
      castShadow={
        part.group !== 'floor' &&
        part.mat !== 'projection' &&
        part.group !== 'ceiling' &&
        !['glass', 'showerglass', 'door_glass'].includes(part.mat)
      }
      receiveShadow
      visible={
        !hiddenWallFurniture &&
        !hideFloorJoint &&
        !hiddenPart(part, options.editor) &&
        (part.mat !== 'projection' ||
          options.lighting === 'cinema' ||
          options.interior === 'screen' ||
          options.interior === 'passage' ||
          options.interior === 'console')
      }
      geometry={resources.geometries[part.shape]}
    >
      {options.interior && !clipped && interiorGeometry(part)}
      {detail ??
        (floor ? (
          <primitive object={floor.material} attach="material" dispose={null} />
        ) : (
          <meshStandardMaterial
            name={material.name}
            color={adjustedColor ?? material.color}
            opacity={material.opacity}
            roughness={material.roughness}
            metalness={material.metalness}
            map={material.map}
            bumpMap={material.bumpMap}
            bumpScale={material.bumpScale}
            emissive={bulb ? '#ffcd84' : material.emissive}
            emissiveIntensity={bulb || material.emissiveIntensity}
            onBeforeCompile={surface?.onBeforeCompile ?? material.onBeforeCompile}
            customProgramCacheKey={
              surface?.customProgramCacheKey ?? material.customProgramCacheKey.bind(material)
            }
            envMapIntensity={PERFORMANCE_PROFILES[options.performanceProfile].environmentIntensity}
            transparent={material.transparent}
            depthWrite={material.depthWrite}
            side={material.side}
            clipShadows
            clippingPlanes={clipped ? [resources.clippingPlane] : []}
          />
        ))}
    </mesh>
  );
}

export function ApartmentScene({
  model,
  presentation: snapshot,
  options,
  meshes,
  caps,
  children,
}: Props) {
  const invalidate = useThree((state) => state.invalidate);
  const presentation = useMemo(
    () => snapshot ?? withKitchenHeight(model, options.kitchenHeight),
    [snapshot, model, options.kitchenHeight],
  );
  const surfaces = useMemo(() => coveredFloorSurfaces(model), [model]);
  const floorEnabled = !!options.flooring && surfaces.size > 0;
  const [floor, setFloor] = useState<{
    model: ApartmentModel;
    resources: FloorPreviewResources;
  } | null>(null);
  const [floorError, setFloorError] = useState<unknown>(null);
  useLayoutEffect(() => {
    setFloorError(null);
    if (!floorEnabled) {
      setFloor(null);
      return;
    }
    const resources = createFloorPreviewResources(invalidate, (error) => setFloorError(error));
    setFloor({ model, resources });
    return () => resources.dispose();
  }, [model, floorEnabled, invalidate]);
  const floorResources = floor?.model === model && floorEnabled ? floor.resources : undefined;
  useLayoutEffect(() => {
    if (floorResources && options.flooring) floorResources.setSelection(options.flooring);
  }, [floorResources, options.flooring]);
  const cutHeight = effectiveCutHeight(options.mode, options.cutHeight);
  const [allocated, setAllocated] = useState<{
    model: ApartmentModel;
    resources: SceneResources;
  } | null>(null);
  useLayoutEffect(() => {
    const resources = createSceneResources(model);
    setAllocated({ model, resources });
    return () => resources.dispose();
  }, [model]);
  const environmentIntensity =
    PERFORMANCE_PROFILES[options.performanceProfile].environmentIntensity;
  useLayoutEffect(() => {
    if (allocated) allocated.resources.clippingPlane.constant = cutHeight;
  }, [allocated, cutHeight]);
  useLayoutEffect(() => {
    if (!allocated) return;
    for (const material of [
      ...Object.values(allocated.resources.materials),
      allocated.resources.capMaterial,
    ])
      material.envMapIntensity = environmentIntensity;
    if (floorResources) floorResources.material.envMapIntensity = environmentIntensity;
  }, [allocated, environmentIntensity, floorResources]);
  const sunlightRef = useRef<THREE.DirectionalLight>(null);
  const targetRef = useRef<THREE.Group>(null);
  const instances = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    if (!instances.current) return;
    return batchPrimitives(instances.current, meshes, caps);
  }, [
    allocated,
    meshes,
    caps,
    presentation,
    cutHeight,
    options.mode,
    options.furnitureVisible,
    !!options.interior,
    options.lighting,
    options.editor?.hidden,
    options.editor?.colors,
  ]);
  useLayoutEffect(() => {
    const light = sunlightRef.current;
    if (!light || !targetRef.current) return;
    light.target = targetRef.current;
    // The light and the apartment are stationary during camera movement.
    light.shadow.autoUpdate = false;
    light.shadow.needsUpdate = true;
  }, [
    allocated,
    presentation,
    options.performanceProfile,
    options.mode,
    options.furnitureVisible,
    !!options.interior,
    options.lighting,
    options.editor?.hidden,
    cutHeight,
  ]);
  if (floorError) throw new Error('Не удалось загрузить текстуру пола', { cause: floorError });
  if (!allocated || allocated.model !== model) return null;
  const { resources } = allocated;
  const { shadowMapSize } = PERFORMANCE_PROFILES[options.performanceProfile];
  const showSofa = detailVisible(presentation, options);
  const evening = options.lighting === 'evening',
    cinema = options.lighting === 'cinema';
  const groups = new Map<string, number[]>();
  presentation.parts.forEach((part, index) => {
    const indices = groups.get(part.group) ?? [];
    indices.push(index);
    groups.set(part.group, indices);
  });
  return (
    <>
      <hemisphereLight
        args={[cinema ? 0xb3c3ef : 0xdce8f5, 0xbca88b, cinema ? 0.34 : evening ? 0.7 : 1.25]}
      />
      <RoomLight options={options} />
      <directionalLight
        key={options.performanceProfile}
        name="sunlight"
        ref={sunlightRef}
        position={[-4, 14, -5]}
        intensity={cinema ? 0.18 : evening ? 0.42 : options.interior ? 1.86 : 2.8}
        castShadow={shadowMapSize > 0}
        shadow-mapSize={[shadowMapSize || 1, shadowMapSize || 1]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-camera-near={0.5}
        shadow-camera-far={45}
        shadow-bias={-0.00025}
        shadow-normalBias={0.025}
      />
      <group ref={targetRef} position={[5, 0, 4]} />
      {options.furnitureVisible &&
        presentation.parts
          .filter(
            (part) =>
              part.mat === 'kitchen_light' &&
              !hiddenPart(part, options.editor) &&
              (options.mode === 'full' || part.pos[1] - part.size[1] / 2 < cutHeight),
          )
          .flatMap((strip) =>
            Array.from({ length: 3 }, (_, index) => (
              <pointLight
                key={`${strip.name}-${index}`}
                name={`kitchen-light-${index}`}
                position={[
                  strip.pos[0] + strip.size[0] * ((index + 0.5) / 3 - 0.5),
                  strip.pos[1] - 0.025,
                  strip.pos[2] - 0.08,
                ]}
                color="#ffd89a"
                intensity={cinema ? 0.023 : evening ? 0.09 : 0.05}
                distance={1.1}
                decay={2}
              />
            )),
          )}
      {Array.from(groups, ([groupName, indices]) => (
        <group
          key={groupName}
          name={groupName}
          visible={
            (groupName !== 'ceiling' || !!options.interior) &&
            (groupName !== 'furniture' || options.furnitureVisible)
          }
        >
          {indices.map((index) => (
            <PartMesh
              key={index}
              part={presentation.parts[index]!}
              showSofa={showSofa}
              originalIndex={index}
              options={options}
              meshes={meshes}
              resources={resources}
              floor={
                floorResources &&
                isCoveredFloor(presentation.parts[index]!, surfaces) &&
                !isLegacyFloorJoint(presentation.parts[index]!)
                  ? floorResources
                  : undefined
              }
              hideFloorJoint={
                !!floorResources &&
                isCoveredFloor(presentation.parts[index]!, surfaces) &&
                isLegacyFloorJoint(presentation.parts[index]!)
              }
            />
          ))}
        </group>
      ))}
      <group name="cutCaps" visible={options.mode !== 'full'}>
        {presentation.parts.map((part, index) => {
          const bottom = part.pos[1] - part.size[1] / 2;
          const top = part.pos[1] + part.size[1] / 2;
          if (
            part.shape !== 'box' ||
            part.mat === 'projection' ||
            hiddenPart(part, options.editor) ||
            !['walls', 'furniture'].includes(part.group) ||
            bottom >= cutHeight - 1e-7 ||
            top <= cutHeight + 1e-7
          )
            return null;
          const capMaterial =
            part.group === 'walls' ? resources.capMaterial : resources.materials[part.mat];
          const tint = partColor(part, options.editor);
          if (!capMaterial) throw new Error(`Unknown model material: ${part.mat}`);
          return (
            <mesh
              key={tint ? 'painted-' + index : index}
              ref={(mesh) => {
                if (!caps) return;
                if (mesh) caps[index] = mesh;
                else delete caps[index];
              }}
              geometry={resources.geometries.box}
              material={tint ? undefined : capMaterial}
              position={[part.pos[0], cutHeight - 0.002, part.pos[2]]}
              rotation={[0, part.rot, 0]}
              scale={[part.size[0], 0.008, part.size[2]]}
              userData={{ group: part.group, sourceIndex: index }}
              visible={part.group !== 'furniture' || options.furnitureVisible}
            >
              {tint && (
                <meshStandardMaterial
                  color={tint}
                  roughness={capMaterial.roughness}
                  envMapIntensity={environmentIntensity}
                />
              )}
            </mesh>
          );
        })}
      </group>
      <group ref={instances} name="opaque-instances" />
      {children}
    </>
  );
}
