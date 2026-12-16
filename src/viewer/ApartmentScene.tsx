import {
  useLayoutEffect,
  useState,
  useCallback,
  useRef,
  useMemo,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { useThree, type ThreeElements } from '@react-three/fiber';
import * as THREE from 'three';
import type { ApartmentModel, ModelPart } from '../model/types.ts';
import type { ApartmentMesh, ViewerOptions } from './types.ts';
import { PERFORMANCE_PROFILES } from './performance.ts';
import {
  CLIPPED_GROUPS,
  createSceneResources,
  partEffectiveCut,
  type SceneResources,
} from './scene-resources.ts';
import { AUTO_CUT_HEIGHT, effectiveCutHeight } from './cut-height.ts';
import {
  buildWallCutIndex,
  DEFAULT_AUTO_CUT_POSE,
  evaluateAutoWallCut,
  type AutoCutState,
} from './wall-cut.ts';
import { withKitchenHeight } from '../model/kitchen-height.ts';
import { kitchenSurfaceShader } from './kitchen-surface.ts';
import { WallMotion } from './wall-motion.ts';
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

export interface SceneAutoCutController {
  applyAutoCut(next: AutoCutState, now?: number): boolean;
}

const EMPTY_CLIPPING_PLANES: THREE.Plane[] = [];

function computePartVisibility(
  part: ModelPart,
  hiddenAboveCut: boolean,
  hideFloorJoint: boolean,
  options: ViewerOptions,
): boolean {
  // The continuous rounded vessel replaces its four export rim pieces indoors.
  if (options.interior && (part.name === 'Bath basin lip' || part.name === 'Bath basin end'))
    return false;
  return (
    !hiddenAboveCut &&
    !hideFloorJoint &&
    !hiddenPart(part, options.editor) &&
    (part.mat !== 'projection' ||
      options.lighting === 'cinema' ||
      options.interior === 'screen' ||
      options.interior === 'passage' ||
      options.interior === 'console')
  );
}

interface Props {
  model: ApartmentModel;
  /** Optional world-space snapshot. The base model still owns the shared resource pool. */
  presentation?: ApartmentModel;
  options: ViewerOptions;
  autoCut?: AutoCutState;
  autoCutControllerRef?: MutableRefObject<SceneAutoCutController | null>;
  meshes: ApartmentMesh[];
  caps?: THREE.Mesh[];
  children?: ReactNode;
}

function PartMesh({
  part,
  originalIndex,
  options,
  autoCut,
  meshes,
  resources,
  autoPlaneTuple,
  manualPlaneTuple,
  standingPlaneTuple,
  ledUpdaters,
  floor,
  hideFloorJoint,
  showSofa,
}: {
  part: ModelPart;
  originalIndex: number;
  options: ViewerOptions;
  autoCut?: AutoCutState;
  meshes: ApartmentMesh[];
  resources: SceneResources;
  autoPlaneTuple: THREE.Plane[];
  manualPlaneTuple: THREE.Plane[];
  standingPlaneTuple: THREE.Plane[];
  ledUpdaters: Map<number, (cut: number | undefined) => void>;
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
  const partCut = partEffectiveCut(part, originalIndex, options.mode, cutHeight, autoCut);
  const windowView = !!options.interior && /^North window [12] glazing$/.test(part.name);
  const surface = useMemo(() => {
    if (windowView)
      return options.lighting === 'cinema' || options.lighting === 'evening'
        ? nightWindow
        : dayWindow;
    if (part.mat === 'projection') return projector;
    if (part.mat === 'kitchen_wood') return kitchenSurfaceShader('wood');
    if (part.mat === 'green_tile') return kitchenSurfaceShader('tile', part.tileSize);
    return roomSurface(part);
  }, [
    part.name,
    part.mat,
    part.group,
    part.tileSize?.[0],
    part.tileSize?.[1],
    windowView,
    options.lighting,
  ]);
  const setLed =
    surface && 'setLed' in surface && typeof surface.setLed === 'function'
      ? surface.setLed
      : undefined;
  const applyLedForCut = useCallback(
    (cut: number | undefined) => {
      if (!setLed) return;
      if (
        part.mat === 'green_tile' &&
        !options.editor?.hidden.includes('kitchen-light') &&
        part.name.startsWith('Kitchen backsplash')
      ) {
        const fullTopY = Math.round((part.pos[1] + part.size[1] / 2) * 100000) / 100000;
        const ledOn = cut === undefined || cut >= fullTopY - 0.014;
        setLed(ledOn ? fullTopY : undefined);
      } else {
        setLed(undefined);
      }
    },
    [setLed, part, options.editor?.hidden],
  );
  useLayoutEffect(() => {
    if (!setLed) return;
    ledUpdaters.set(originalIndex, applyLedForCut);
    return () => {
      ledUpdaters.delete(originalIndex);
    };
  }, [setLed, ledUpdaters, originalIndex, applyLedForCut]);
  // Avoid clipping coplanar top faces: GPU precision otherwise produces stripes at 2.70 m.
  const clipped = partCut !== undefined && part.pos[1] + part.size[1] / 2 > partCut + 1e-7;
  const hiddenAboveCut =
    clipped &&
    (options.mode === 'auto' || options.mode === 'low'
      ? part.group === 'furniture' || part.group === 'windows' || part.group === 'doors'
      : part.group === 'furniture') &&
    part.pos[1] - part.size[1] / 2 >= partCut - 1e-7;
  const clippable = CLIPPED_GROUPS.has(part.group);
  const planeTuple = !clippable
    ? EMPTY_CLIPPING_PLANES
    : clipped
      ? options.mode === 'auto'
        ? autoPlaneTuple
        : manualPlaneTuple
      : standingPlaneTuple;
  const visible = computePartVisibility(part, hiddenAboveCut, hideFloorJoint, options);
  useLayoutEffect(() => {
    applyLedForCut(partCut);
    // Auto moves meshes directly between React commits. On exit a prop may
    // compare equal to the previous JSX value while the live mesh still differs.
    const mesh = meshes[originalIndex];
    if (!mesh || !clippable || options.mode === 'auto') return;
    mesh.visible = visible;
    if (!(showSofa && upholstered(part))) mesh.material.clippingPlanes = planeTuple;
  }, [
    applyLedForCut,
    partCut,
    options.mode,
    visible,
    clippable,
    planeTuple,
    meshes,
    originalIndex,
    showSofa,
    part,
  ]);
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
      clipping={planeTuple[0]}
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
      visible={visible}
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
            clippingPlanes={planeTuple}
          />
        ))}
    </mesh>
  );
}

export function ApartmentScene({
  model,
  presentation: snapshot,
  options,
  autoCut,
  autoCutControllerRef,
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
  const fallbackIndex = useMemo(
    () => (options.mode === 'auto' && !autoCut ? buildWallCutIndex(presentation) : undefined),
    [options.mode === 'auto' && !autoCut, presentation],
  );
  const appliedAutoCutRef = useRef<{ prop?: AutoCutState; active?: AutoCutState }>({});
  if (options.mode !== 'auto') {
    appliedAutoCutRef.current = {};
  } else if (autoCut !== appliedAutoCutRef.current.prop) {
    appliedAutoCutRef.current = { prop: autoCut, active: autoCut };
  }
  const activeAutoCut =
    options.mode === 'auto'
      ? (appliedAutoCutRef.current.active ??
        (fallbackIndex ? evaluateAutoWallCut(fallbackIndex, DEFAULT_AUTO_CUT_POSE) : undefined))
      : undefined;
  const [allocated, setAllocated] = useState<{
    model: ApartmentModel;
    resources: SceneResources;
  } | null>(null);
  useLayoutEffect(() => {
    const resources = createSceneResources(model);
    setAllocated({ model, resources });
    return () => resources.dispose();
  }, [model]);
  const planeTuples = useMemo(
    () =>
      allocated
        ? {
            auto: [allocated.resources.autoClippingPlane],
            manual: [allocated.resources.clippingPlane],
            standing: [allocated.resources.standingClippingPlane],
          }
        : undefined,
    [allocated],
  );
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
  const motion = useMemo(() => new WallMotion(), [model, options.mode]);
  const moving = useCallback((i: number) => !!motion.planesFor(i), [motion]);
  const batchCleanupRef = useRef<(() => void) | null>(null);
  const ledUpdatersRef = useRef(new Map<number, (cut: number | undefined) => void>());
  const autoCapMeshesRef = useRef(new Map<number, THREE.Mesh>());
  const showSofa = detailVisible(presentation, options);
  const latestSceneRef = useRef({
    presentation,
    options,
    allocated,
    planeTuples,
    floorResources,
    surfaces,
    showSofa,
    meshes,
    caps,
  });
  latestSceneRef.current = {
    presentation,
    options,
    allocated,
    planeTuples,
    floorResources,
    surfaces,
    showSofa,
    meshes,
    caps,
  };
  useLayoutEffect(() => {
    batchCleanupRef.current?.();
    batchCleanupRef.current = null;
    if (!instances.current) return;
    batchCleanupRef.current = batchPrimitives(
      instances.current,
      meshes,
      caps,
      motion.active ? moving : undefined,
    );
    return () => {
      batchCleanupRef.current?.();
      batchCleanupRef.current = null;
    };
  }, [
    allocated,
    meshes,
    caps,
    presentation,
    cutHeight,
    activeAutoCut?.key,
    options.mode,
    options.furnitureVisible,
    !!options.interior,
    options.lighting,
    options.editor?.hidden,
    options.editor?.colors,
  ]);
  useLayoutEffect(() => {
    if (!autoCutControllerRef) return;
    autoCutControllerRef.current = {
      applyAutoCut(next, now) {
        const current = latestSceneRef.current;
        if (
          current.options.mode !== 'auto' ||
          !current.allocated ||
          !current.planeTuples ||
          current.allocated.model !== model
        ) {
          return false;
        }
        const regroup = motion.update(
          appliedAutoCutRef.current.active ?? activeAutoCut,
          next,
          model.metadata.ceilingHeight,
          now,
        );
        appliedAutoCutRef.current.active = next;
        for (let index = 0; index < current.presentation.parts.length; index++) {
          const part = current.presentation.parts[index]!;
          const planes = motion.planesFor(index);
          if (!regroup && !planes) continue;
          const partCut =
            planes?.[0]?.constant ?? (next.isPartCut(index) ? AUTO_CUT_HEIGHT : undefined);
          const clipped = partCut !== undefined && part.pos[1] + part.size[1] / 2 > partCut + 1e-7;
          const mesh = current.meshes[index];
          if (mesh) {
            const hiddenAboveCut =
              clipped &&
              (part.group === 'furniture' || part.group === 'windows' || part.group === 'doors') &&
              part.pos[1] - part.size[1] / 2 >= partCut - 1e-7;
            const hideFloorJoint =
              !!current.floorResources &&
              isCoveredFloor(part, current.surfaces) &&
              isLegacyFloorJoint(part);
            mesh.visible = computePartVisibility(
              part,
              hiddenAboveCut,
              hideFloorJoint,
              current.options,
            );
            if (
              CLIPPED_GROUPS.has(part.group) &&
              !(current.showSofa && upholstered(part)) &&
              !Array.isArray(mesh.material)
            ) {
              mesh.material.clippingPlanes = clipped
                ? (planes ?? current.planeTuples.auto)
                : current.planeTuples.standing;
            }
          }
          ledUpdatersRef.current.get(index)?.(partCut);
          const capMesh = autoCapMeshesRef.current.get(index);
          if (capMesh) {
            const bottom = part.pos[1] - part.size[1] / 2;
            const top = part.pos[1] + part.size[1] / 2;
            const activeCap =
              partCut !== undefined && bottom < partCut - 1e-7 && top > partCut + 1e-7;
            if (activeCap && partCut !== undefined) {
              capMesh.position.y = partCut - 0.002;
              capMesh.userData.cutHeight = partCut;
            }
            capMesh.visible =
              activeCap && (part.group !== 'furniture' || current.options.furnitureVisible);
            if (current.caps) {
              if (activeCap) current.caps[index] = capMesh;
              else delete current.caps[index];
            }
          }
        }
        if (regroup) {
          batchCleanupRef.current?.();
          batchCleanupRef.current = null;
          if (instances.current) {
            batchCleanupRef.current = batchPrimitives(
              instances.current,
              current.meshes,
              current.caps,
              motion.active ? moving : undefined,
            );
          }
        }
        if (sunlightRef.current) {
          sunlightRef.current.shadow.needsUpdate = true;
        }
        return motion.active;
      },
    };
    return () => {
      autoCutControllerRef.current = null;
    };
  }, [autoCutControllerRef, model, motion, moving, activeAutoCut]);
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
    activeAutoCut?.key,
  ]);
  if (floorError) throw new Error('Не удалось загрузить текстуру пола', { cause: floorError });
  if (!allocated || allocated.model !== model) return null;
  const { resources } = allocated;
  const tuples = planeTuples!;
  const { shadowMapSize } = PERFORMANCE_PROFILES[options.performanceProfile];
  const wetRoom = options.interior?.startsWith('bath-') || options.interior?.startsWith('shower-');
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
        args={
          wetRoom
            ? [
                evening ? 0xffd6a1 : 0xfff5e8,
                0xe8d2be,
                (evening ? 1.34 : 2.16) *
                  (PERFORMANCE_PROFILES[options.performanceProfile].localLights ? 0.69 : 1),
              ]
            : [cinema ? 0xb3c3ef : 0xdce8f5, 0xbca88b, cinema ? 0.34 : evening ? 0.7 : 1.25]
        }
      />
      <RoomLight options={options} />
      <directionalLight
        key={options.performanceProfile}
        name="sunlight"
        ref={sunlightRef}
        position={[-4, 14, -5]}
        intensity={
          wetRoom
            ? evening
              ? 0.12
              : 0.43
            : cinema
              ? 0.18
              : evening
                ? 0.42
                : options.interior
                  ? 1.86
                  : 2.8
        }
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
              autoCut={activeAutoCut}
              meshes={meshes}
              resources={resources}
              autoPlaneTuple={tuples.auto}
              manualPlaneTuple={tuples.manual}
              standingPlaneTuple={tuples.standing}
              ledUpdaters={ledUpdatersRef.current}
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
          const partCut = partEffectiveCut(part, index, options.mode, cutHeight, activeAutoCut);
          const bottom = part.pos[1] - part.size[1] / 2;
          const top = part.pos[1] + part.size[1] / 2;
          const baseEligible =
            part.shape === 'box' &&
            part.mat !== 'projection' &&
            !hiddenPart(part, options.editor) &&
            (part.group === 'walls' || part.group === 'furniture');
          const autoCandidate =
            options.mode === 'auto' &&
            baseEligible &&
            (activeAutoCut?.partRuleIndex[index] ?? -1) >= 0 &&
            top > AUTO_CUT_HEIGHT + 1e-7;
          const activeCap =
            baseEligible &&
            partCut !== undefined &&
            bottom < partCut - 1e-7 &&
            top > partCut + 1e-7;
          if (!autoCandidate && !activeCap) return null;
          const capHeight = options.mode === 'auto' ? AUTO_CUT_HEIGHT : (partCut ?? cutHeight);
          const capMaterial =
            part.group === 'walls' ? resources.capMaterial : resources.materials[part.mat];
          const tint = partColor(part, options.editor);
          if (!capMaterial) throw new Error(`Unknown model material: ${part.mat}`);
          return (
            <mesh
              key={`${options.mode === 'auto' ? 'auto' : 'fixed'}-${tint ? 'painted-' : ''}${index}`}
              ref={(mesh) => {
                if (mesh && autoCandidate) autoCapMeshesRef.current.set(index, mesh);
                else autoCapMeshesRef.current.delete(index);
                if (!caps) return;
                if (mesh && activeCap) caps[index] = mesh;
                else delete caps[index];
              }}
              geometry={resources.geometries.box}
              material={tint ? undefined : capMaterial}
              position={[part.pos[0], capHeight - 0.002, part.pos[2]]}
              rotation={[0, part.rot, 0]}
              scale={[part.size[0], 0.008, part.size[2]]}
              userData={{ group: part.group, sourceIndex: index, cutHeight: capHeight }}
              visible={activeCap && (part.group !== 'furniture' || options.furnitureVisible)}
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
