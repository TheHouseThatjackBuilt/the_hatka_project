import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from './components/ui/Button.tsx';
import { Select } from './components/ui/Select.tsx';
import {
  INTERIORS,
  interiorRoom,
  stepView,
  type InteriorView,
  type Lighting,
} from './viewer/interior.ts';
import { RoomViews } from './components/RoomViews.tsx';
import type { ViewerOptions, ViewMode } from './viewer/types.ts';
import { ViewerToolbar } from './components/ViewerToolbar.tsx';
import { ViewerViewport } from './components/ViewerViewport.tsx';
import { ViewerFooter } from './components/ViewerFooter.tsx';
import { useApartmentViewer } from './hooks/useApartmentViewer.ts';
import { DEFAULT_VIEWER_OPTIONS } from './viewer/options.ts';
import { readKitchenHeight, writeKitchenHeight } from './viewer/kitchen-options.ts';
import {
  readLaunchPreferences,
  writeAutoLaunch,
  writeGraphicsProfile,
} from './viewer/launch-options.ts';
import type { PerformanceProfile } from './viewer/performance.ts';
import { MeasurementPanel } from './components/MeasurementPanel.tsx';
import { ObjectEditor } from './components/ObjectEditor.tsx';
import { initialEditor, roomOf, type RoomId } from './viewer/editor.ts';
import {
  DEFAULT_FLOOR_SELECTION,
  readFloorSelection,
  writeFloorSelection,
} from './viewer/flooring-options.ts';
import './design-system/fonts.css';
import './design-system/tokens.css';

const MODEL_DOWNLOAD_URL = `${import.meta.env.BASE_URL}models/apartment/apartment.glb`;

export function App() {
  const [initialPreferences] = useState(() => readLaunchPreferences());
  const [launched, setLaunched] = useState(initialPreferences.autoLaunch);
  const [autoLaunch, setAutoLaunch] = useState(initialPreferences.autoLaunch);
  const [options, setOptions] = useState<ViewerOptions>(() => {
    let flooring = { ...DEFAULT_FLOOR_SELECTION };
    let kitchenHeight = DEFAULT_VIEWER_OPTIONS.kitchenHeight;
    try {
      flooring = readFloorSelection(window.localStorage);
      kitchenHeight = readKitchenHeight(window.localStorage);
    } catch {
      /* Storage can be blocked. */
    }
    return {
      ...DEFAULT_VIEWER_OPTIONS,
      performanceProfile: initialPreferences.performanceProfile,
      flooring,
      kitchenHeight,
    };
  });
  const handlePerformanceProfileChange = useCallback((performanceProfile: PerformanceProfile) => {
    writeGraphicsProfile(performanceProfile);
    setOptions((current) => ({ ...current, performanceProfile }));
  }, []);
  const handleAutoLaunchChange = useCallback((nextAutoLaunch: boolean) => {
    writeAutoLaunch(nextAutoLaunch);
    setAutoLaunch(nextAutoLaunch);
  }, []);
  const handleToolbarOptionsChange = useCallback((next: ViewerOptions) => {
    setOptions((current) => {
      if (next.performanceProfile !== current.performanceProfile) {
        writeGraphicsProfile(next.performanceProfile);
      }
      return next;
    });
  }, []);
  const handleLaunch = useCallback(() => {
    setLaunched(true);
  }, []);
  useEffect(() => {
    if (!options.flooring) return;
    try {
      writeFloorSelection(window.localStorage, options.flooring);
    } catch {
      /* Keep the in-memory choice. */
    }
  }, [options.flooring]);
  useEffect(() => {
    if (options.kitchenHeight === undefined) return;
    try {
      writeKitchenHeight(window.localStorage, options.kitchenHeight);
    } catch {
      /* Keep the in-memory choice. */
    }
  }, [options.kitchenHeight]);
  const measurementButtonRef = useRef<HTMLButtonElement>(null);
  const editorButtonRef = useRef<HTMLButtonElement>(null);
  const [room, setRoom] = useState<RoomId>('living');
  const selectObject = useCallback((id: string | null) => {
    const owner = id ? roomOf(id) : undefined;
    if (owner) setRoom(owner);
    setOptions((current) =>
      current.editor?.active
        ? { ...current, editor: { ...current.editor, selected: id, focus: undefined } }
        : current,
    );
  }, []);
  const closeEditor = useCallback(() => {
    setOptions((current) => ({
      ...current,
      editor: {
        ...(current.editor ?? initialEditor),
        active: false,
        selected: null,
        focus: undefined,
      },
    }));
    editorButtonRef.current?.focus();
  }, []);
  const [interior, setInterior] = useState<ViewerOptions['interior']>();
  const [lighting, setLighting] = useState<Lighting>('day');
  const view = useMemo<ViewerOptions>(
    () =>
      interior
        ? {
            ...options,
            interior,
            lighting:
              interiorRoom(interior).value !== 'front' && lighting === 'cinema'
                ? 'evening'
                : lighting,
            mode: 'full',
            measurementTool: 'off',
            furnitureVisible: true,
            labelsVisible: false,
          }
        : options,
    [options, interior, lighting],
  );
  const onModeChange = useCallback((mode: ViewMode) => {
    setOptions((current) => ({ ...current, mode }));
  }, []);
  const {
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
  } = useApartmentViewer(view, onModeChange, selectObject, launched);
  const disabled = status !== 'ready';
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (
        interior &&
        (event.key === 'ArrowRight' || event.key === 'ArrowLeft') &&
        !(event.target instanceof Element && event.target.closest('input,[role="combobox"]'))
      ) {
        setInterior(stepView(interior, event.key === 'ArrowLeft' ? -1 : 1));
        return;
      }
      if (event.key === 'Escape' && interior) {
        setInterior(undefined);
        return;
      }
      if (event.key === 'Escape' && options.editor?.active) {
        if (options.editor.selected) selectObject(null);
        else closeEditor();
        return;
      }
      if (event.key !== 'Escape' || options.measurementTool === 'off') return;
      if (
        measurement.pinned ||
        measurement.pointCount > 0 ||
        measurement.selectedIds.length > 0 ||
        measurement.result
      )
        viewerRef.current?.measurement({ type: 'clear' });
      else {
        setOptions((current) => ({ ...current, measurementTool: 'off' }));
        measurementButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [measurement, options.measurementTool, interior, options.editor, selectObject, closeEditor]);

  return (
    <main id="apartment-view" className="hatka-theme" data-interior={interior}>
      <header className="page-header">
        {interior ? (
          <Select
            className="interior-room"
            label="Комната"
            options={INTERIORS}
            value={interiorRoom(interior).value}
            onValueChange={(id) => setInterior(id as InteriorView)}
          />
        ) : (
          <h1>
            Хатка <span>· 3D-модель квартиры</span>
          </h1>
        )}
        <div className="view-actions">
          <Button
            size="sm"
            disabled={disabled}
            onClick={() => setInterior(interior ? undefined : 'front')}
          >
            {interior ? 'К квартире' : 'Интерьеры'}
          </Button>
          {!interior && (
            <a
              className="hatka-button hatka-button--secondary hatka-control--sm"
              href={MODEL_DOWNLOAD_URL}
              download
              title="Исходная расстановка и цвета, кухня 950 мм. Изменения редактора и эффекты просмотра не входят в GLB"
            >
              Исходный GLB
            </a>
          )}
        </div>
      </header>
      {interior && (
        <RoomViews
          view={interior}
          onView={setInterior}
          lighting={view.lighting ?? 'day'}
          onLighting={setLighting}
        />
      )}
      {status !== 'setup' && (
        <ViewerToolbar
          options={options}
          autoLaunch={autoLaunch}
          disabled={disabled}
          onChange={handleToolbarOptionsChange}
          onAutoLaunchChange={handleAutoLaunchChange}
          measurementButtonRef={measurementButtonRef}
          editorButtonRef={editorButtonRef}
          onEditor={() => {
            if (options.editor?.active) closeEditor();
            else
              setOptions((current) => ({
                ...current,
                measurementTool: 'off',
                editor: { ...(current.editor ?? initialEditor), active: true },
              }));
          }}
        />
      )}
      <ViewerViewport
        viewportRef={viewportRef}
        labelsRef={labelsRef}
        status={status}
        loadingStage={loadingStage}
        errorMessage={errorMessage}
        downloadUrl={MODEL_DOWNLOAD_URL}
        performanceProfile={options.performanceProfile}
        autoLaunch={autoLaunch}
        onPerformanceProfileChange={handlePerformanceProfileChange}
        onAutoLaunchChange={handleAutoLaunchChange}
        onLaunch={handleLaunch}
      />
      <div className="viewer-fit-area" ref={fitAreaRef} aria-hidden="true" />
      {status === 'ready' && !interior && options.editor?.active && (
        <ObjectEditor
          options={options}
          objects={objects}
          room={room}
          onRoom={setRoom}
          onChange={setOptions}
          onSelect={selectObject}
          onClose={closeEditor}
        />
      )}
      {status === 'ready' && !interior && (
        <MeasurementPanel
          tool={options.measurementTool}
          snapshot={measurement}
          onToolChange={(measurementTool) => setOptions({ ...options, measurementTool })}
          onSelect={(id, slot) => viewerRef.current?.measurement({ type: 'select', id, slot })}
          onClear={() => viewerRef.current?.measurement({ type: 'clear' })}
          onClose={() => {
            setOptions((current) => ({ ...current, measurementTool: 'off' }));
            measurementButtonRef.current?.focus();
          }}
        />
      )}
      {status !== 'setup' && !interior && (
        <ViewerFooter
          editing={!!options.editor?.active}
          mode={options.mode}
          cutHeight={options.cutHeight}
          focusRoomLabel={focusRoomLabel}
          disabled={disabled}
          panMode={options.panMode}
          onPanToggle={() => setOptions((current) => ({ ...current, panMode: !current.panMode }))}
          onFit={() => viewerRef.current?.fit()}
          onReset={() => viewerRef.current?.reset()}
          onTop={() => viewerRef.current?.top()}
          onRotate={(angle) => viewerRef.current?.rotate(angle)}
          onZoom={(factor) => viewerRef.current?.zoom(factor)}
        />
      )}
    </main>
  );
}
