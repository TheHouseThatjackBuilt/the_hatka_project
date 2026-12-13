import { StrictMode, useMemo, useState, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { buildApartment } from '../../../src/modeling/build-apartment.ts';
import { ApartmentScene } from '../../../src/viewer/ApartmentScene.tsx';
import { StudioEnvironment } from '../../../src/viewer/StudioEnvironment.tsx';
import { DEFAULT_VIEWER_OPTIONS } from '../../../src/viewer/options.ts';
import { DEFAULT_FLOOR_SELECTION } from '../../../src/viewer/flooring-options.ts';
import {
  isKitchenCounterHeight,
  type KitchenCounterHeight,
} from '../../../src/model/kitchen-types.ts';
import type { ApartmentMesh } from '../../../src/viewer/types.ts';

function Camera({ view }: { view: 'front' | 'columns' }) {
  const { camera, invalidate } = useThree();
  useLayoutEffect(() => {
    if (view === 'front') {
      camera.position.set(4.85, 1.55, 0.12);
      camera.lookAt(4.85, 1.35, 3.168);
    } else {
      camera.position.set(3.55, 1.5, 1.5);
      camera.lookAt(6.1, 1.4, 2.13);
    }
    camera.updateMatrixWorld();
    invalidate();
  }, [view, camera, invalidate]);
  return null;
}
function Detail() {
  const model = useMemo(() => buildApartment(), []);
  const meshes = useMemo<ApartmentMesh[]>(() => [], []);
  const [height, setHeight] = useState<KitchenCounterHeight>(0.95);
  const [view, setView] = useState<'front' | 'columns'>('front');
  return (
    <>
      <header>
        <span>Кухня · тот же гарнитур и материалы, потолок скрыт</span>
        <button onClick={() => setView('front')}>Фасады</button>
        <button onClick={() => setView('columns')}>Колонны</button>
        <label>
          Высота столешницы{' '}
          <select
            aria-label="Высота столешницы"
            value={height}
            onChange={(event) => {
              const value = Number(event.currentTarget.value);
              if (isKitchenCounterHeight(value)) setHeight(value);
            }}
          >
            <option value="0.9">900 мм</option>
            <option value="0.95">950 мм</option>
            <option value="1">1000 мм</option>
          </select>
        </label>
      </header>
      <div className="scene">
        <Canvas
          frameloop="demand"
          shadows
          dpr={[1, 1.5]}
          camera={{ position: [4.85, 1.55, 0.12], fov: 58, near: 0.02, far: 50 }}
          gl={{ antialias: true, localClippingEnabled: true }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1;
            gl.shadowMap.type = THREE.PCFSoftShadowMap;
          }}
        >
          <ApartmentScene
            model={model}
            meshes={meshes}
            options={{
              ...DEFAULT_VIEWER_OPTIONS,
              mode: 'full',
              performanceProfile: 'quality',
              flooring: DEFAULT_FLOOR_SELECTION,
              kitchenHeight: height,
            }}
          >
            <StudioEnvironment />
            <Camera view={view} />
          </ApartmentScene>
        </Canvas>
      </div>
    </>
  );
}
const detailRoot = createRoot(document.getElementById('root')!);
detailRoot.render(
  <StrictMode>
    <Detail />
  </StrictMode>,
);
import.meta.hot?.dispose(() => detailRoot.unmount());
