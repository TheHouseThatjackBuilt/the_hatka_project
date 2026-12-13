import {
  StrictMode,
  useMemo,
  useRef,
  useState,
  useLayoutEffect,
  type MutableRefObject,
} from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ApartmentScene } from '../../../src/viewer/ApartmentScene.tsx';
import { StudioEnvironment } from '../../../src/viewer/StudioEnvironment.tsx';
import { ContactShadows } from '../../../src/viewer/ContactShadows.tsx';
import { createCameraController } from '../../../src/viewer/camera.ts';
import { bindCanvasControls } from '../../../src/viewer/controls.ts';
import { createRoomLabels } from '../../../src/viewer/labels.ts';
import { createMeasurements } from '../../../src/viewer/measurements.ts';
import { DEFAULT_VIEWER_OPTIONS } from '../../../src/viewer/options.ts';
import { DEFAULT_FLOOR_SELECTION } from '../../../src/viewer/flooring-options.ts';
import {
  PERFORMANCE_OPTIONS,
  PERFORMANCE_PROFILES,
  renderDpr,
} from '../../../src/viewer/performance.ts';
import { effectiveCutHeight } from '../../../src/viewer/cut-height.ts';
import type { ApartmentMesh, ViewerOptions } from '../../../src/viewer/types.ts';
import type {
  MeasurementSnapshot,
  MeasurementTool,
} from '../../../src/viewer/measurement-types.ts';
import { buildApartment } from '../../../src/modeling/build-apartment.ts';
import type { ApartmentModel } from '../../../src/model/types.ts';
import { studySource, withSofa, upholstered, detailVisible, type Variant } from './sofa.ts';
import { withChairPose, type ChairPose } from './placement.ts';
import { Cloth } from './fabric.tsx';
import { benchmark, type BenchmarkResult } from './benchmark.ts';
import '../../../src/design-system/fonts.css';
import '../../../src/design-system/tokens.css';
import './study.css';

const views = { front: 'Фронт · 8', side: 'Сбоку · 5', cut: 'Срез', top: 'План', full: 'Стены' };
const variants = { original: 'Исходный', clay: 'Форма', fabric: 'Ткань' };
const tools = {
  off: 'Выкл.',
  objects: 'Предмет',
  points: 'Две точки',
  distance: 'Два предмета',
  rooms: 'Комната',
};
type View = keyof typeof views;
type Actions = {
  fit: () => void;
  run: (signal: AbortSignal) => Promise<BenchmarkResult>;
  select: (id: string) => void;
};
type SceneProps = {
  model: ApartmentModel;
  view: View;
  options: ViewerOptions;
  meshes: ApartmentMesh[];
  caps: THREE.Mesh[];
  actions: MutableRefObject<Actions | null>;
  onResult: (result: MeasurementSnapshot['result']) => void;
};

function Inspection({ model, view, options, meshes, caps, actions, onResult }: SceneProps) {
  const { gl, scene, invalidate, size } = useThree();
  const canvas = gl.domElement;
  const height = effectiveCutHeight(options.mode, options.cutHeight);
  const heightRef = useRef(height);
  const manual = useMemo(
    () =>
      createCameraController(
        canvas,
        meshes,
        invalidate,
        undefined,
        undefined,
        () => heightRef.current,
      ),
    [canvas, meshes, invalidate],
  );
  const lens = useMemo(() => new THREE.PerspectiveCamera(54, 1, 0.025, 50), []);
  const interior = view === 'front' || view === 'side';
  const camera = interior ? lens : manual.camera;
  const measurements = useRef<ReturnType<typeof createMeasurements> | null>(null);
  const labels = useRef<ReturnType<typeof createRoomLabels> | null>(null);
  const first = useRef(true);
  const pinned = useRef<string[]>([]);
  useLayoutEffect(() => {
    heightRef.current = height;
    meshes.length = model.parts.length;
    caps.length = model.parts.length;
  }, [model, height, meshes, caps]);
  useLayoutEffect(() => {
    const viewport = canvas.closest<HTMLElement>('.viewport')!;
    const names = createRoomLabels(
      viewport.querySelector('#ap-room-labels')!,
      model.labels,
      invalidate,
    );
    const measure = createMeasurements(
      viewport,
      canvas,
      model,
      meshes,
      caps,
      options,
      invalidate,
      (s) => {
        pinned.current = s.pinned ? s.selectedIds : [];
        onResult(s.result);
      },
    );
    for (const id of pinned.current) measure.command({ type: 'select', id });
    labels.current = names;
    measurements.current = measure;
    // Perspective views are repeatable fixed shots. Keep pointer selection, block orbit.
    const controller = interior
      ? { ...manual, rotate: () => {}, panPixels: () => {}, zoomAt: () => {} }
      : manual;
    const controls = bindCanvasControls(canvas, controller, measure.interaction);
    return () => {
      controls.dispose();
      measure.dispose();
      names.dispose();
      measurements.current = null;
      labels.current = null;
    };
  }, [model, canvas, manual, interior, meshes, caps, invalidate, onResult]);
  useLayoutEffect(() => {
    measurements.current?.setOptions(options);
    invalidate();
  }, [options, model, invalidate]);
  useLayoutEffect(() => {
    if (!size.width || !size.height) return;
    if (interior) {
      const aspect = size.width / size.height;
      const front = view === 'front';
      lens.aspect = aspect;
      lens.fov = THREE.MathUtils.radToDeg(
        2 * Math.atan(Math.max(front ? 0.435 : 0.4, (front ? 0.9 : 0.6) / aspect)),
      );
      if (front) {
        lens.position.set(1.574, 1.14, 3.02);
        lens.lookAt(1.574, 0.85, 0.48);
      } else {
        lens.position.set(1.96, 1.05, 2.04);
        lens.lookAt(0.68, 0.65, 0.56);
      }
      lens.updateProjectionMatrix();
      lens.updateMatrixWorld();
    } else {
      manual.setMode(options.mode);
      manual.reset();
    }
    invalidate();
  }, [manual, view, size.width, size.height, lens, interior, options.mode, invalidate]);
  useLayoutEffect(() => {
    actions.current = {
      fit: () => manual.fit(),
      select: (id) => {
        measurements.current?.command({ type: 'clear' });
        measurements.current?.command({ type: 'select', id });
        if (options.measurementTool === 'distance')
          measurements.current?.command({ type: 'select', id: 'dining-table' });
        invalidate();
      },
      run: async (signal) => {
        const rotating = manual.camera.clone();
        const center = new THREE.Vector3(5.12, 0.35, 3.92);
        const offset = rotating.position.clone().sub(center);
        const axis = new THREE.Vector3(0, 1, 0);
        try {
          return await benchmark(
            gl,
            (angle) => {
              rotating.position.copy(offset).applyAxisAngle(axis, angle).add(center);
              rotating.lookAt(center);
              rotating.updateMatrixWorld();
              gl.render(scene, rotating);
            },
            signal,
          );
        } finally {
          invalidate();
        }
      },
    };
    return () => {
      actions.current = null;
    };
  }, [actions, manual, scene, gl, invalidate, options.measurementTool]);
  useFrame(() => {
    if (!size.width || !size.height) return;
    if (!interior) {
      manual.advance();
      manual.update();
    }
    measurements.current?.update(camera, size.width, size.height);
    labels.current?.update(camera, size.width, size.height, options.mode, options.labelsVisible);
    gl.render(scene, camera);
    if (first.current) {
      first.current = false;
      canvas.dataset.firstDraw = performance.now().toFixed(1);
    }
    canvas.dataset.stats = JSON.stringify({
      sofa: meshes
        .filter((m) => m.userData.measurementId === 'sofa')
        .map((m) => m.geometry.index?.count),
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      textures: gl.info.memory.textures,
      geometries: gl.info.memory.geometries,
      frame: gl.info.render.frame,
      position: camera.position.toArray(),
      projection: camera.projectionMatrix.elements,
    });
  }, 1);
  return null;
}

function App() {
  const source = useMemo(() => studySource(buildApartment()), []);
  const [view, setView] = useState<View>(() =>
    new URLSearchParams(location.search).get('view') === 'cut' ? 'cut' : 'front',
  );
  const [variant, setVariant] = useState<Variant>(() =>
    new URLSearchParams(location.search).get('variant') === 'original' ? 'original' : 'fabric',
  );
  const [pose, setPose] = useState<ChairPose>('base');
  const [tool, setTool] = useState<MeasurementTool>('off');
  const [result, setResult] = useState<MeasurementSnapshot['result']>(null);
  const [settings, setSettings] = useState<ViewerOptions>({
    ...DEFAULT_VIEWER_OPTIONS,
    flooring: DEFAULT_FLOOR_SELECTION,
    labelsVisible: false,
    performanceProfile:
      new URLSearchParams(location.search).get('profile') === 'balanced' ? 'balanced' : 'quality',
  });
  const interior = view === 'front' || view === 'side';
  const options = useMemo<ViewerOptions>(
    () => ({
      ...settings,
      measurementTool: tool,
      mode: view === 'cut' || view === 'top' ? view : 'full',
    }),
    [view, tool, settings],
  );
  const base = useMemo(() => withSofa(source, variant), [source, variant]);
  const model = useMemo(() => withChairPose(base, pose), [base, pose]);
  const meshes = useMemo<ApartmentMesh[]>(() => [], []);
  const caps = useMemo<THREE.Mesh[]>(() => [], []);
  const actions = useRef<Actions | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<BenchmarkResult | null>(null);
  const profile = PERFORMANCE_PROFILES[options.performanceProfile];
  const detailed = detailVisible(model, options);
  useLayoutEffect(() => () => abort.current?.abort(), []);
  useLayoutEffect(() => setReport(null), [view, variant, settings, pose]);
  async function measure() {
    if (!actions.current) return;
    const controller = new AbortController();
    abort.current = controller;
    setReport(null);
    setBusy(true);
    try {
      const data = await actions.current.run(controller.signal);
      if (!data.aborted) setReport(data);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="hatka-theme" data-busy={busy}>
      <header>
        <div className="brand">
          <strong>Хатка</strong>
          <span>Гостиная / 01</span>
        </div>
        <nav aria-label="Ракурс">
          {(Object.keys(views) as View[]).map((v) => (
            <button key={v} disabled={busy} aria-pressed={view === v} onClick={() => setView(v)}>
              {views[v]}
            </button>
          ))}
        </nav>
        <a href="/">К квартире ↗</a>
      </header>
      <section
        className="viewport"
        aria-label="Сравнение дивана"
        style={{ pointerEvents: busy ? 'none' : undefined }}
      >
        <Canvas
          frameloop="demand"
          shadows={profile.shadowMapSize ? 'soft' : false}
          dpr={renderDpr(options.performanceProfile, window.devicePixelRatio)}
          gl={{ antialias: true, localClippingEnabled: true }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1;
          }}
        >
          <ApartmentScene
            model={source}
            presentation={model}
            options={options}
            meshes={meshes}
            caps={caps}
            detail={(p) =>
              detailed && upholstered(p) ? (
                <Cloth
                  key={variant}
                  overview={!interior}
                  part={p}
                  neutral={variant === 'clay'}
                  environment={profile.environmentIntensity}
                />
              ) : null
            }
          >
            {interior && (
              <pointLight
                position={[1.45, 1.92, 0.52]}
                color="#ffefdb"
                intensity={2.2}
                distance={4.5}
                decay={2}
              />
            )}
            {profile.environmentIntensity > 0 && <StudioEnvironment />}
            {profile.contactShadows && options.furnitureVisible && (
              <ContactShadows
                meshes={meshes}
                revision={[variant, pose, view, options.cutHeight].join('/')}
              />
            )}
            <Inspection
              model={model}
              view={view}
              options={options}
              meshes={meshes}
              caps={caps}
              actions={actions}
              onResult={setResult}
            />
          </ApartmentScene>
        </Canvas>
        <div id="ap-room-labels" />
        {result && tool !== 'off' && (
          <output>
            <b>{result.title}</b>
            {result.values.map((v) => (
              <span key={v.label}>
                {v.label} {v.value}
              </span>
            ))}
          </output>
        )}
      </section>
      <aside>
        <div className="eyebrow">01 &nbsp; / &nbsp; Мягкая мебель</div>
        <h1>Диван у окна</h1>
        <p>
          3 122 × 1 150 мм по плану
          <br />
          Высоты и детали приближённые
        </p>
        <fieldset disabled={busy}>
          <legend>Сравнение</legend>
          <div className="choices">
            {(Object.keys(variants) as Variant[]).map((v) => (
              <button key={v} aria-pressed={variant === v} onClick={() => setVariant(v)}>
                {variants[v]}
              </button>
            ))}
          </div>
          {view === 'cut' && (
            <label>
              Срез · {options.cutHeight.toFixed(2).replace('.', ',')} м
              <input
                aria-label="Высота среза"
                type="range"
                min=".3"
                max="2.7"
                step=".05"
                value={options.cutHeight}
                onChange={(e) => setSettings({ ...settings, cutHeight: +e.target.value })}
              />
            </label>
          )}
          {variant !== 'original' && !detailed && (
            <small>На срезе показана упрощённая форма.</small>
          )}
          <label>
            Графика
            <select
              value={options.performanceProfile}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  performanceProfile: e.target.value as ViewerOptions['performanceProfile'],
                })
              }
            >
              {PERFORMANCE_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <label>
              <input
                type="checkbox"
                checked={options.furnitureVisible}
                onChange={(e) => setSettings({ ...settings, furnitureVisible: e.target.checked })}
              />
              Мебель
            </label>
            <label>
              <input
                type="checkbox"
                disabled={options.mode === 'full'}
                checked={options.mode !== 'full' && options.labelsVisible}
                onChange={(e) => setSettings({ ...settings, labelsVisible: e.target.checked })}
              />
              Названия
            </label>
          </div>
          <label>
            Размеры
            <select value={tool} onChange={(e) => setTool(e.target.value as MeasurementTool)}>
              {Object.entries(tools).map(([v, name]) => (
                <option key={v} value={v}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {tool === 'objects' && (
            <div className="row">
              {['Диван', 'Южный стул'].map((name, i) => (
                <button
                  disabled={!options.furnitureVisible}
                  key={name}
                  onClick={() => actions.current?.select(i ? 'dining-chair-south' : 'sofa')}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {tool === 'distance' && (
            <button
              disabled={!options.furnitureVisible}
              onClick={() => actions.current?.select('dining-chair-south')}
            >
              Стул и обеденный стол
            </button>
          )}
          {!interior && (
            <>
              <label>
                Южный стул
                <select value={pose} onChange={(e) => setPose(e.target.value as ChairPose)}>
                  <option value="base">На месте</option>
                  <option value="moved">+400 мм</option>
                  <option value="turned">+400 мм, 90°</option>
                </select>
              </label>
              <button onClick={() => actions.current?.fit()}>Вписать</button>
            </>
          )}
        </fieldset>
        <small>
          {interior
            ? 'Фиксированная камера для сравнения.'
            : 'Мышь вращает вид, Shift перемещает, колесо приближает.'}
        </small>
        {view === 'cut' && (
          <button
            className="measure"
            onClick={() => (busy ? abort.current?.abort() : void measure())}
          >
            {busy ? 'Остановить замер' : 'Замерить вращение'}
          </button>
        )}
        {report && (
          <details>
            <summary>Результаты замера</summary>
            <pre>{JSON.stringify(report, null, 2)}</pre>
          </details>
        )}
      </aside>
    </main>
  );
}
export function mountStudy(element: HTMLElement) {
  const root = createRoot(element);
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  return () => root.unmount();
}
