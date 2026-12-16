import React from 'react';
import { PERFORMANCE_PROFILES } from './performance.ts';
import type { ViewerOptions } from './types.ts';
export const ROOM_LIGHTS = {
  'lounge-track': [1.47, 2.42, 1.825],
  'cook-track': [4.87, 2.38, 1.973],
  'dining-pendants': [4.45, 1.54, 0.56],
  sconce: [2.899, 1.634, 0.49],
  'console-lamp': [0.214, 0.568, 2.907],
} as const;
export function RoomLight({ options }: { options: ViewerOptions }) {
  if (!options.interior || !PERFORMANCE_PROFILES[options.performanceProfile].localLights) {
    return null;
  }
  const day = options.lighting !== 'evening' && options.lighting !== 'cinema';
  const cinema = options.lighting === 'cinema';
  const fill = day ? 1.56 : cinema ? 0.25 : 0.43;
  const hidden = options.editor?.hidden ?? [];
  // Keep the same eight light slots across room changes to reuse compiled programs.
  const bath = options.interior.startsWith('bath-');
  const shower = options.interior.startsWith('shower-');
  if (bath || shower) {
    const x = bath ? 0.92 : 5.843;
    const z = bath ? 4.47 : 5.79;
    const fixtures =
      !hidden.includes(bath ? 'main-light' : 'ensuite-light') && options.furnitureVisible;
    const sconces = bath && !hidden.includes('main-sconces') && options.furnitureVisible;
    return (
      <>
        {[
          [-0.37, -0.39],
          [0.37, -0.39],
          [-0.37, 0.39],
          [0.37, 0.39],
        ].map(([dx, dz], i) => (
          <pointLight
            key={i}
            position={[x + dx!, 2.39, z + dz!]}
            distance={3.55}
            color="#ffe2ba"
            intensity={fixtures ? (day ? 0.52 : 0.34) : 0}
          />
        ))}
        {[-0.28, 0.28].map((dz) => (
          <pointLight
            key={dz}
            position={[0.245, 2.14, 4.851 + dz]}
            color="#ffd595"
            distance={1.9}
            intensity={sconces ? 0.19 : 0}
          />
        ))}
        <pointLight
          position={[x, 1.24, z]}
          color="#fff1d9"
          distance={2.85}
          intensity={day ? 0.26 : 0.12}
        />
        <pointLight
          position={[6.46, 1.62, 5.256]}
          color="#fff9d8"
          distance={1.65}
          intensity={shower && day && !hidden.includes('ensuite-blocks') ? 0.32 : 0}
        />
      </>
    );
  }
  return (
    <React.Fragment>
      {[1.48, 4.36].map((x) => (
        <pointLight
          key={x}
          position={[x, 1.96, 1.144]}
          color={day ? '#fff5e3' : '#abb9ff'}
          intensity={fill}
          distance={5.5}
          decay={1.6}
        />
      ))}
      {Object.entries(ROOM_LIGHTS).map(([id, position]) => {
        const track = id.endsWith('track');
        const local = id === 'sconce' || id === 'console-lamp';
        const active =
          options.furnitureVisible && !day && !hidden.includes(id) && !(cinema && track);
        return (
          <pointLight
            key={id}
            name={id}
            position={[...position]}
            color={local ? '#ffbf72' : '#ffdba2'}
            intensity={active ? (track ? 2.6 : local ? 0.38 : 1.04) * (cinema ? 0.55 : 1) : 0}
            distance={local ? 1.54 : 4.7}
            decay={1.7}
          />
        );
      })}
      <pointLight
        name="projection-glow"
        position={[0.98, 1.39, 2.82]}
        color="#ffcc96"
        intensity={cinema && options.furnitureVisible && !hidden.includes('projector') ? 0.53 : 0}
        distance={2.2}
      />
    </React.Fragment>
  );
}
export function fixtureBrightness(mat: string, lighting: ViewerOptions['lighting']) {
  if (mat === 'spot') return lighting === 'evening' ? 2.8 : 0.08;
  if (mat === 'sconce' || mat === 'warm_bulb')
    return lighting === 'cinema' ? 1.1 : lighting === 'evening' ? 2.6 : 0.66;
  return 0;
}
