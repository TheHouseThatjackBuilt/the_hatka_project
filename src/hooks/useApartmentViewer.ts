import { useEffect, useRef, useState } from 'react';
import { parseApartmentModel } from '../model/parse-model.ts';
import type { ApartmentModel } from '../model/types.ts';
import type { ViewerHandle, ViewerOptions, ViewerStatus, ViewMode } from '../viewer/types.ts';
import { EMPTY_MEASUREMENT_SNAPSHOT } from '../viewer/measurement-types.ts';
import type { MeasurementSnapshot } from '../viewer/measurement-types.ts';
import type { EditorObject } from '../viewer/editor.ts';

type PrefetchResult = { ok: true; model: ApartmentModel } | { ok: false; error: unknown };

interface PrefetchState {
  settled: boolean;
  promise: Promise<PrefetchResult>;
}

async function fetchAndParseModel(signal: AbortSignal): Promise<ApartmentModel> {
  const response = await fetch(`${import.meta.env.BASE_URL}models/apartment/model.json`, {
    signal,
  });
  if (!response.ok) throw new Error(`Model request failed: ${response.status}`);
  const data: unknown = await response.json();
  return parseApartmentModel(data);
}

function formatViewerError(error: unknown): string {
  if (error instanceof Error && error.message) {
    if (error.message.startsWith('Model request failed:')) {
      const code = error.message.slice('Model request failed:'.length).trim();
      return `Не удалось загрузить файл модели (HTTP ${code}).`;
    }
    return error.message;
  }
  return 'Не удалось загрузить 3D-сцену.';
}

export function useApartmentViewer(
  options: ViewerOptions,
  onModeChange: (mode: ViewMode) => void,
  onSelect: (id: string | null) => void,
  launched: boolean,
) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const fitAreaRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<ViewerHandle | null>(null);
  const prefetchRef = useRef<PrefetchState | null>(null);
  const latestOptions = useRef(options);
  const latestModeChange = useRef(onModeChange);
  const [objects, setObjects] = useState<EditorObject[]>([]);
  const selectRef = useRef(onSelect);
  const [status, setStatus] = useState<ViewerStatus>(launched ? 'loading' : 'setup');
  const [loadingStage, setLoadingStage] = useState<string | null>(
    launched ? 'Загрузка модели…' : null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [measurement, setMeasurement] = useState<MeasurementSnapshot>(EMPTY_MEASUREMENT_SNAPSHOT);
  const [focusRoomLabel, setFocusRoomLabel] = useState<string>('Кухня-гостиная');

  useEffect(() => {
    latestOptions.current = options;
    latestModeChange.current = onModeChange;
    selectRef.current = onSelect;
    viewerRef.current?.setOptions(options);
  }, [options, onModeChange, onSelect]);

  useEffect(() => {
    const abort = new AbortController();
    const state: PrefetchState = {
      settled: false,
      promise: Promise.resolve({ ok: false, error: null }),
    };
    state.promise = (async (): Promise<PrefetchResult> => {
      try {
        const model = await fetchAndParseModel(abort.signal);
        state.settled = true;
        return { ok: true, model };
      } catch (error) {
        state.settled = true;
        return { ok: false, error };
      }
    })();
    prefetchRef.current = state;
    // Also runs during StrictMode's development check and React Fast Refresh.
    return () => {
      abort.abort();
      if (prefetchRef.current === state) prefetchRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!launched) {
      setStatus('setup');
      setLoadingStage(null);
      setErrorMessage(null);
      return;
    }
    const viewport = viewportRef.current;
    const labels = labelsRef.current;
    if (!viewport || !labels) return;
    const abort = new AbortController();
    let activeViewer: ViewerHandle | null = null;
    setStatus('loading');
    setErrorMessage(null);
    setMeasurement(EMPTY_MEASUREMENT_SNAPSHOT);

    const start = async () => {
      setFocusRoomLabel('Кухня-гостиная');
      try {
        let model: ApartmentModel;
        const prefetch = prefetchRef.current;
        if (prefetch) {
          if (!prefetch.settled) setLoadingStage('Загрузка модели…');
          const result = await prefetch.promise;
          if (abort.signal.aborted) return;
          if (!result.ok) throw result.error;
          model = result.model;
        } else {
          setLoadingStage('Загрузка модели…');
          model = await fetchAndParseModel(abort.signal);
          if (abort.signal.aborted) return;
        }

        setLoadingStage('Подготовка геометрии…');
        const { createViewer } = await import('../viewer/index.tsx');
        if (abort.signal.aborted) return;

        activeViewer = createViewer(
          viewport,
          labels,
          model,
          latestOptions.current,
          (error) => {
            if (abort.signal.aborted) return;
            console.error('Apartment viewer:', error);
            setStatus('error');
            setLoadingStage(null);
            setErrorMessage(formatViewerError(error));
            setMeasurement(EMPTY_MEASUREMENT_SNAPSHOT);
          },
          (snapshot) => {
            if (!abort.signal.aborted) setMeasurement(snapshot);
          },
          () => {
            const rect = fitAreaRef.current?.getBoundingClientRect();
            if (!rect) return undefined;
            const canvasRect = viewport.getBoundingClientRect();
            return {
              left: rect.left - canvasRect.left,
              top: rect.top - canvasRect.top,
              width: rect.width,
              height: rect.height,
            };
          },
          (mode) => latestModeChange.current(mode),
          {
            onCatalog: (items) => {
              if (!abort.signal.aborted) setObjects(items);
            },
            onSelect: (id) => {
              if (!abort.signal.aborted) selectRef.current(id);
            },
          },
          (label) => {
            if (!abort.signal.aborted) setFocusRoomLabel(label);
          },
          (stage) => {
            if (!abort.signal.aborted) setLoadingStage(stage);
          },
        );
        viewerRef.current = activeViewer;
        await activeViewer.ready;
        if (abort.signal.aborted) return;
        setStatus('ready');
      } catch (error) {
        if (abort.signal.aborted) return;
        console.error('Apartment viewer:', error);
        setStatus('error');
        setLoadingStage(null);
        setErrorMessage(formatViewerError(error));
        setMeasurement(EMPTY_MEASUREMENT_SNAPSHOT);
      }
    };

    void start();
    // Also runs during StrictMode's development check and React Fast Refresh.
    return () => {
      abort.abort();
      activeViewer?.dispose();
      if (viewerRef.current === activeViewer) viewerRef.current = null;
    };
  }, [launched]);

  return {
    viewportRef,
    labelsRef,
    fitAreaRef,
    viewerRef,
    status,
    loadingStage,
    errorMessage,
    measurement,
    objects,
    focusRoomLabel,
  };
}
