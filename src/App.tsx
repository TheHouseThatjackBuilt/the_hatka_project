import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from './components/ui/Button.tsx';
import { SegmentedControl } from './components/ui/SegmentedControl.tsx';
import type { ViewerOptions, ViewMode } from './viewer/types.ts';
import { ViewerToolbar } from './components/ViewerToolbar.tsx';
import { ViewerViewport } from './components/ViewerViewport.tsx';
import { ViewerFooter } from './components/ViewerFooter.tsx';
import { useApartmentViewer } from './hooks/useApartmentViewer.ts';
import { DEFAULT_VIEWER_OPTIONS } from './viewer/options.ts';
import { readKitchenHeight, writeKitchenHeight } from './viewer/kitchen-options.ts';
import { MeasurementPanel } from './components/MeasurementPanel.tsx';
import {
  DEFAULT_FLOOR_SELECTION,
  readFloorSelection,
  writeFloorSelection,
} from './viewer/flooring-options.ts';
import './design-system/fonts.css';
import './design-system/tokens.css';

const MODEL_DOWNLOAD_URL = `${import.meta.env.BASE_URL}models/apartment/apartment.glb`;

export function App() {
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
      flooring,
      kitchenHeight,
    };
  });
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
    writeKitchenHeight(window.localStorage, options.kitchenHeight);
  }, [options.kitchenHeight]);
  const measurementButtonRef = useRef<HTMLButtonElement>(null);
  const [interior, setInterior] = useState<ViewerOptions['interior']>();
  const view = useMemo<ViewerOptions>(
    () =>
      interior
        ? {
            ...options,
            interior,
            mode: 'full',
            measurementTool: 'off',
            furnitureVisible: true,
            labelsVisible: false,
          }
        : options,
    [options, interior],
  );
  const onModeChange = useCallback((mode: ViewMode) => {
    setOptions((current) => ({ ...current, mode }));
  }, []);
  const { viewportRef, labelsRef, fitAreaRef, viewerRef, status, measurement } = useApartmentViewer(
    view,
    onModeChange,
  );
  const disabled = status !== 'ready';
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && interior) {
        setInterior(undefined);
        return;
      }
      if (event.defaultPrevented || event.key !== 'Escape' || options.measurementTool === 'off')
        return;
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
  }, [measurement, options.measurementTool, interior]);

  return (
    <main id="apartment-view" className="hatka-theme" data-interior={interior}>
      <header className="page-header">
        <h1>
          Хатка <span>{interior ? '· Диван в гостиной' : '· 3D-модель квартиры'}</span>
        </h1>
        <div className="view-actions">
          <Button
            size="sm"
            disabled={disabled}
            onClick={() => setInterior(interior ? undefined : 'front')}
          >
            {interior ? 'К квартире' : 'Диван'}
          </Button>
          {interior ? (
            <SegmentedControl
              size="sm"
              label="Ракурс дивана"
              options={[
                { value: 'front', label: 'Спереди' },
                { value: 'side', label: 'Сбоку' },
              ]}
              value={interior}
              onValueChange={(v) => setInterior(v === 'side' ? 'side' : 'front')}
            />
          ) : (
            <a
              className="hatka-button hatka-button--secondary hatka-control--sm"
              href={MODEL_DOWNLOAD_URL}
              download
              title="Исходный экспорт с прежним диваном и кухней 950 мм, без пробных материалов и вариантов высоты"
            >
              Исходный GLB
            </a>
          )}
        </div>
      </header>
      <ViewerToolbar
        options={options}
        disabled={disabled}
        onChange={setOptions}
        measurementButtonRef={measurementButtonRef}
      />
      <ViewerViewport
        viewportRef={viewportRef}
        labelsRef={labelsRef}
        status={status}
        downloadUrl={MODEL_DOWNLOAD_URL}
      />
      <div className="viewer-fit-area" ref={fitAreaRef} aria-hidden="true" />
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
      {!interior && (
        <ViewerFooter
          mode={options.mode}
          cutHeight={options.cutHeight}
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
