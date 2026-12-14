import { frameInterior } from './interior.ts';
import { Component, StrictMode, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { createRoot, extend, useFrame, useThree, type RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { ApartmentScene } from './ApartmentScene.tsx';
import { createCameraController, type CameraController } from './camera.ts';
import { bindCanvasControls } from './controls.ts';
import { createRoomLabels } from './labels.ts';
import type { ApartmentModel } from '../model/types.ts';
import type { ApartmentMesh, FitRect, ViewerHandle, ViewerOptions, ViewMode } from './types.ts';
import { createMeasurements } from './measurements.ts';
import { createResizeFit } from './resize-fit.ts';
import { PERFORMANCE_PROFILES, renderDpr } from './performance.ts';
import { StudioEnvironment } from './StudioEnvironment.tsx';
import { ContactShadows } from './ContactShadows.tsx';
import { effectiveCutHeight, normalizeCutHeight } from './cut-height.ts';
import { withSofa } from './sofa.ts';
import { catalog, type EditorObject } from './editor.ts';
import { ObjectHighlight } from './ObjectHighlight.tsx';
import type { MeasurementSnapshot } from './measurement-types.ts';

extend({
  Group: THREE.Group,
  Mesh: THREE.Mesh,
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  HemisphereLight: THREE.HemisphereLight,
  DirectionalLight: THREE.DirectionalLight,
  PointLight: THREE.PointLight,
  PlaneGeometry: THREE.PlaneGeometry,
  MeshBasicMaterial: THREE.MeshBasicMaterial,
});

class SceneBoundary extends Component<
  { children: ReactNode; onError(error: unknown): void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function ViewerFrame({
  camera,
  labels,
  viewport,
  options,
  controls,
  measurements,
  onReady,
  onError,
}: {
  camera: CameraController;
  labels: ReturnType<typeof createRoomLabels>;
  viewport: HTMLElement;
  options: ViewerOptions;
  controls: ReturnType<typeof bindCanvasControls>;
  measurements: ReturnType<typeof createMeasurements>;
  onReady(): void;
  onError(error: unknown): void;
}) {
  const set = useThree((state) => state.set);
  const lens = useMemo(
    () => Object.assign(new THREE.PerspectiveCamera(54, 1, 0.025, 50), { manual: true }),
    [],
  );
  const interior = options.interior;
  useLayoutEffect(() => {
    if (interior) camera.stop();
    else camera.setMode(options.mode, true);
    set({ camera: interior ? lens : camera.camera });
  }, [camera, options.mode, interior, set, lens]);
  const editorOpen = !!options.editor?.active;
  const previousEditor = useRef(editorOpen);
  useLayoutEffect(() => {
    if (editorOpen !== previousEditor.current) camera.reframeEditor();
    previousEditor.current = editorOpen;
  }, [camera, editorOpen]);
  const focus = options.editor?.focus;
  useLayoutEffect(() => {
    if (focus && !interior && options.editor?.active) camera.fit(true, focus.id);
  }, [focus, camera]);
  useLayoutEffect(() => {
    controls.setPanMode(options.panMode);
  }, [controls, options.panMode]);
  useFrame(() => {
    if (!viewport.clientWidth || !viewport.clientHeight) return;
    try {
      if (interior) {
        frameInterior(lens, interior, viewport.clientWidth / viewport.clientHeight);
      } else {
        camera.advance();
        camera.update();
      }
      const active = interior ? lens : camera.camera;
      measurements.update(active, viewport.clientWidth, viewport.clientHeight);
      labels.update(
        active,
        viewport.clientWidth,
        viewport.clientHeight,
        options.mode,
        options.labelsVisible,
      );
      onReady();
    } catch (error) {
      onError(error);
    }
  });
  return null;
}

// A separate canvas per mount isolates Fiber's deferred root cleanup from the next mount.
// configure() is awaited here so WebGL failures reach the existing loading/error UI.
export function createViewer(
  viewport: HTMLElement,
  labelLayer: HTMLElement,
  source: ApartmentModel,
  initialOptions: ViewerOptions,
  onError: (error: unknown) => void,
  onMeasurement: (snapshot: MeasurementSnapshot) => void = () => {},
  getFitRect?: () => FitRect | undefined,
  onModeChange: (mode: ViewMode) => void = () => {},
  editorEvents?: {
    onCatalog: (objects: EditorObject[]) => void;
    onSelect: (id: string | null) => void;
  },
): ViewerHandle {
  const model = withSofa(source);
  editorEvents?.onCatalog(catalog(model, initialOptions.kitchenHeight));
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.localClippingEnabled = true;
  renderer.toneMappingExposure = 1;
  const root = createRoot(canvas);
  const meshes: ApartmentMesh[] = [];
  const caps: THREE.Mesh[] = [];
  let state: RootState | undefined;
  let disposed = false;
  let options = { ...initialOptions, cutHeight: normalizeCutHeight(initialOptions.cutHeight) };
  let resolveReady!: () => void;
  let rejectReady!: (error: unknown) => void;
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  const invalidate = () => {
    if (!disposed) state?.invalidate();
  };
  const camera = createCameraController(viewport, meshes, invalidate, getFitRect, undefined, () =>
    effectiveCutHeight(options.mode, options.cutHeight),
  );
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const syncMotion = () => camera.setReducedMotion(motionPreference.matches);
  syncMotion();
  const resizeFit = createResizeFit(
    () => {
      if (!disposed) camera.fit();
    },
    () => viewport.clientWidth > 0 && viewport.clientHeight > 0,
  );
  Object.assign(camera.camera, { manual: true });
  let labels: ReturnType<typeof createRoomLabels>;
  let controls: ReturnType<typeof bindCanvasControls>;
  let observer: ResizeObserver;
  let measurements: ReturnType<typeof createMeasurements>;
  try {
    labels = createRoomLabels(labelLayer, model.labels, invalidate);
    measurements = createMeasurements(
      viewport,
      canvas,
      model,
      meshes,
      caps,
      options,
      invalidate,
      onMeasurement,
      editorEvents?.onSelect,
    );
    controls = bindCanvasControls(canvas, camera, measurements.interaction);
    observer = new ResizeObserver(resize);
    viewport.append(canvas);
    window.addEventListener('resize', onWindowResize);
    motionPreference.addEventListener('change', syncMotion);
    canvas.addEventListener('pointerdown', cancelResizeFit);
    canvas.addEventListener('wheel', cancelResizeFit, { passive: true });
  } catch (error) {
    motionPreference.removeEventListener('change', syncMotion);
    window.removeEventListener('resize', onWindowResize);
    camera.stop();
    observer!?.disconnect();
    controls!?.dispose();
    labels!?.dispose();
    measurements!?.dispose();
    root.unmount();
    renderer.dispose();
    canvas.remove();
    throw error;
  }

  function resize() {
    if (disposed || !state) return;
    if (!viewport.clientWidth || !viewport.clientHeight) return;
    state.setDpr(renderDpr(options.performanceProfile, window.devicePixelRatio));
    state.setSize(viewport.clientWidth, viewport.clientHeight);
    invalidate();
    if (resizeFit.pending) resizeFit.schedule();
  }
  function onWindowResize() {
    if (disposed) return;
    resize();
    resizeFit.schedule();
  }
  function cancelResizeFit() {
    resizeFit.cancel();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    resizeFit.dispose();
    camera.stop();
    motionPreference.removeEventListener('change', syncMotion);
    window.removeEventListener('resize', onWindowResize);
    canvas.removeEventListener('pointerdown', cancelResizeFit);
    canvas.removeEventListener('wheel', cancelResizeFit);
    observer.disconnect();
    controls.dispose();
    labels.dispose();
    measurements.dispose();
    root.unmount();
    renderer.dispose();
    canvas.remove();
    rejectReady(new DOMException('Viewer disposed', 'AbortError'));
  }
  function fail(error: unknown) {
    if (disposed) return;
    rejectReady(error);
    onError(error);
    // Avoid unmounting the reconciler inside its own commit or frame callback.
    queueMicrotask(dispose);
  }
  function renderScene() {
    if (disposed || !state) return;
    const profile = PERFORMANCE_PROFILES[options.performanceProfile];
    root.render(
      <StrictMode>
        <SceneBoundary onError={fail}>
          <ApartmentScene model={model} options={options} meshes={meshes} caps={caps}>
            {profile.environmentIntensity > 0 && <StudioEnvironment />}
            {(profile.contactShadows ||
              (options.interior && options.performanceProfile === 'balanced')) &&
              options.furnitureVisible && (
                <ContactShadows
                  meshes={meshes}
                  revision={`${options.mode}:${effectiveCutHeight(options.mode, options.cutHeight)}:${options.kitchenHeight}:${!!options.interior}:${options.editor?.hidden.join(',') ?? ''}`}
                />
              )}
            <ViewerFrame
              camera={camera}
              labels={labels}
              viewport={viewport}
              options={options}
              controls={controls}
              measurements={measurements}
              onReady={resolveReady}
              onError={fail}
            />
            {options.editor?.active && !options.interior && (
              <ObjectHighlight
                meshes={meshes}
                caps={caps}
                options={options}
                hovered={measurements.hovered}
              />
            )}
          </ApartmentScene>
        </SceneBoundary>
      </StrictMode>,
    );
    invalidate();
  }
  function preset(mode: ViewMode) {
    if (disposed) return;
    resizeFit.cancel();
    if (mode === options.mode) camera.reset(true);
    else {
      options = { ...options, mode };
      measurements.setOptions(options);
      renderScene();
      onModeChange(mode);
    }
  }
  void root
    .configure({
      gl: renderer,
      camera: camera.camera,
      frameloop: 'demand',
      shadows: 'soft',
      dpr: renderDpr(options.performanceProfile, window.devicePixelRatio),
      size: { width: viewport.clientWidth, height: viewport.clientHeight, top: 0, left: 0 },
      onCreated: (created) => {
        state = created;
        resize();
      },
    })
    .then(() => {
      if (disposed) return;
      // Pin presentation after Fiber has applied its renderer defaults.
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1;
      // render() returns the root store before the first React commit.
      state = root.render(null).getState();
      observer.observe(viewport);
      renderScene();
    })
    .catch(fail);

  return {
    ready,
    setOptions(next) {
      if (next.kitchenHeight !== options.kitchenHeight)
        editorEvents?.onCatalog(catalog(model, next.kitchenHeight));
      if (next.mode !== options.mode) resizeFit.cancel();
      options = { ...next, cutHeight: normalizeCutHeight(next.cutHeight) };
      if (!disposed) state?.setDpr(renderDpr(options.performanceProfile, window.devicePixelRatio));
      measurements.setOptions(options);
      renderScene();
    },
    rotate(angle) {
      resizeFit.cancel();
      if (!disposed) camera.rotate(angle);
    },
    zoom(factor) {
      resizeFit.cancel();
      if (!disposed) camera.zoomAt(factor);
    },
    fit() {
      resizeFit.cancel();
      if (!disposed) camera.fit(true);
    },
    reset() {
      preset('cut');
    },
    top() {
      preset('top');
    },
    measurement(command) {
      if (!disposed) measurements.command(command);
    },
    dispose,
  };
}
