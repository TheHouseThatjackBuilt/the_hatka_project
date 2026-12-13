import * as THREE from 'three';

export interface BenchmarkRun {
  cpuMedianMs: number;
  cpuP95Ms: number;
  frameMedianMs: number;
  frameP95Ms: number;
  frames: number;
  calls: number;
  triangles: number;
  textures: number;
  idleRenderFrames: number;
}

export interface BenchmarkResult {
  aborted: boolean;
  durationMs: number;
  viewport: { width: number; height: number; dpr: number };
  renderer: { gpu?: string };
  runs: BenchmarkRun[];
}

const WARMUP_MS = 1_000;
const SAMPLE_MS = 3_000;
const RUNS = 3;
const TAU = Math.PI * 2;

function percentile(values: number[], fraction: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((sorted.length - 1) * fraction));
  return sorted[index] ?? 0;
}

function median(values: number[]) {
  return percentile(values, 0.5);
}

function frame(signal: AbortSignal) {
  return new Promise<{ timestamp: number; rendered: boolean }>((resolve) => {
    const onFrame = (now: number) => {
      if (signal.aborted) {
        resolve({ timestamp: now, rendered: false });
        return;
      }
      resolve({ timestamp: now, rendered: true });
    };
    requestAnimationFrame(onFrame);
  });
}

async function waitForRest(gl: THREE.WebGLRenderer, signal: AbortSignal) {
  const before = gl.info.render.frame;
  const started = performance.now();
  while (performance.now() - started < 1_000) {
    const result = await frame(signal);
    if (!result.rendered) return { aborted: true, frames: 0 };
  }
  return { aborted: false, frames: gl.info.render.frame - before };
}

/**
 * Measures an existing scene without changing renderer settings or ownership.
 * `draw` must synchronously render one frame for the supplied camera angle.
 */
export async function benchmark(
  gl: THREE.WebGLRenderer,
  draw: (angle: number) => void,
  signal: AbortSignal,
): Promise<BenchmarkResult> {
  const started = performance.now();
  const runs: BenchmarkRun[] = [];
  let aborted = false;

  for (let run = 0; run < RUNS && !signal.aborted; run++) {
    const trajectoryStarted = performance.now();
    const warmupStarted = trajectoryStarted;
    let previousFrameTime: number | undefined;
    const frameSamples: number[] = [];
    while (performance.now() - warmupStarted < WARMUP_MS && !signal.aborted) {
      const next = await frame(signal);
      if (!next.rendered) break;
      previousFrameTime = next.timestamp;
      draw(((next.timestamp - trajectoryStarted) / (WARMUP_MS + SAMPLE_MS)) * TAU);
    }

    const samples: number[] = [];
    const sampleStarted = performance.now();
    let frames = 0;
    while (performance.now() - sampleStarted < SAMPLE_MS && !signal.aborted) {
      const next = await frame(signal);
      if (!next.rendered) break;
      if (previousFrameTime !== undefined) frameSamples.push(next.timestamp - previousFrameTime);
      previousFrameTime = next.timestamp;
      const angle = ((next.timestamp - trajectoryStarted) / (WARMUP_MS + SAMPLE_MS)) * TAU;
      const beforeDraw = performance.now();
      draw(angle);
      samples.push(performance.now() - beforeDraw);
      frames++;
    }

    if (signal.aborted) {
      aborted = true;
      break;
    }
    const idle = await waitForRest(gl, signal);
    if (idle.aborted) {
      aborted = true;
      break;
    }
    runs.push({
      cpuMedianMs: median(samples),
      cpuP95Ms: percentile(samples, 0.95),
      frameMedianMs: median(frameSamples),
      frameP95Ms: percentile(frameSamples, 0.95),
      frames,
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      textures: gl.info.memory.textures,
      idleRenderFrames: idle.frames,
    });
  }

  const drawingBufferSize = new THREE.Vector2();
  gl.getDrawingBufferSize(drawingBufferSize);
  const result: BenchmarkResult = {
    aborted: aborted || signal.aborted,
    durationMs: performance.now() - started,
    viewport: {
      width: drawingBufferSize.x,
      height: drawingBufferSize.y,
      dpr: gl.getPixelRatio(),
    },
    renderer: {},
    runs,
  };
  const debug = gl.getContext().getExtension('WEBGL_debug_renderer_info');
  if (debug) {
    const gpu = gl.getContext().getParameter(debug.UNMASKED_RENDERER_WEBGL);
    if (typeof gpu === 'string' && gpu) result.renderer.gpu = gpu;
  }
  return result;
}
