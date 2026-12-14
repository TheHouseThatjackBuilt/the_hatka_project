import { Button } from './ui/Button.tsx';
import { FloatingPanel } from './ui/FloatingPanel.tsx';
import { SegmentedControl } from './ui/SegmentedControl.tsx';
import { Select } from './ui/Select.tsx';
import { Toggle } from './ui/Toggle.tsx';
import { FloorControls } from './FloorControls.tsx';
import { KitchenControls } from './KitchenControls.tsx';
import { FLOOR_COMPARISON_FORMATS } from '../viewer/flooring-options.ts';
import {
  MAX_CUT_HEIGHT,
  MIN_CUT_HEIGHT,
  CUT_HEIGHT_STEP,
  formatCutHeight,
  isViewMode,
  PRIMARY_VIEW_MODES,
} from '../viewer/options.ts';
import { isPerformanceProfile, PERFORMANCE_OPTIONS } from '../viewer/performance.ts';
import type { ViewerOptions } from '../viewer/types.ts';
import type { Ref } from 'react';

interface ViewerToolbarProps {
  options: ViewerOptions;
  autoLaunch: boolean;
  disabled: boolean;
  onChange(options: ViewerOptions): void;
  onAutoLaunchChange(autoLaunch: boolean): void;
  measurementButtonRef: Ref<HTMLButtonElement>;
  editorButtonRef: Ref<HTMLButtonElement>;
  onEditor(): void;
}
export function ViewerToolbar({
  options,
  autoLaunch,
  disabled,
  onChange,
  onAutoLaunchChange,
  measurementButtonRef,
  editorButtonRef,
  onEditor,
}: ViewerToolbarProps) {
  return (
    <div id="ap-toolbar" className="viewer-tools">
      <FloatingPanel className="viewer-view-panel" aria-label="Вид квартиры">
        <SegmentedControl
          label="Вид квартиры"
          options={PRIMARY_VIEW_MODES}
          value={options.mode}
          disabled={disabled}
          orientation="vertical"
          onValueChange={(value) => {
            if (isViewMode(value)) onChange({ ...options, mode: value });
          }}
        />
      </FloatingPanel>
      <FloatingPanel className="viewer-settings-panel" aria-label="Настройки просмотра">
        <Toggle
          label="Мебель"
          checked={options.furnitureVisible}
          disabled={disabled}
          onCheckedChange={(checked) => onChange({ ...options, furnitureVisible: checked })}
        />
        <Toggle
          label="Названия"
          checked={options.labelsVisible}
          disabled={disabled}
          onCheckedChange={(checked) => onChange({ ...options, labelsVisible: checked })}
        />
        <Select
          label="Графика"
          options={PERFORMANCE_OPTIONS}
          value={options.performanceProfile}
          disabled={disabled}
          aria-describedby="performance-profile-help"
          onValueChange={(value) => {
            if (isPerformanceProfile(value)) onChange({ ...options, performanceProfile: value });
          }}
        />
        <span id="performance-profile-help" className="sr-only">
          Быстрее отключает тени; баланс и качество повышают чёткость изображения и теней.
        </span>
        <Toggle
          label="Автозапуск"
          checked={autoLaunch}
          disabled={disabled}
          onCheckedChange={onAutoLaunchChange}
        />
        <Button
          ref={editorButtonRef}
          className="editor-trigger"
          disabled={disabled}
          aria-expanded={!!options.editor?.active}
          aria-controls={options.editor?.active ? 'object-editor' : undefined}
          onClick={onEditor}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 20l5-1 12-12-4-4L5 15zM14 6l4 4M4 20h15" />
          </svg>
          Редактор
        </Button>
        <Button
          ref={measurementButtonRef}
          className="measurement-trigger"
          aria-expanded={options.measurementTool !== 'off'}
          aria-controls={options.measurementTool !== 'off' ? 'ap-measurement-panel' : undefined}
          aria-pressed={options.measurementTool !== 'off'}
          disabled={disabled}
          onClick={() =>
            onChange({
              ...options,
              editor: options.editor?.active
                ? { ...options.editor, active: false, selected: null, focus: undefined }
                : options.editor,
              measurementTool: options.measurementTool === 'off' ? 'objects' : 'off',
            })
          }
        >
          Размеры
        </Button>
        {options.flooring && (
          <FloorControls
            selection={options.flooring}
            formats={FLOOR_COMPARISON_FORMATS}
            disabled={disabled}
            onChange={(flooring) => onChange({ ...options, flooring })}
          />
        )}
        {options.kitchenHeight !== undefined && (
          <KitchenControls
            height={options.kitchenHeight}
            disabled={disabled}
            onChange={(kitchenHeight) => onChange({ ...options, kitchenHeight })}
          />
        )}
        <details className="manual-cut">
          <summary>Ручной срез</summary>
          <div className="manual-cut-body">
            <Toggle
              label="По высоте"
              checked={options.mode === 'cut'}
              disabled={disabled}
              onCheckedChange={(checked) =>
                onChange({ ...options, mode: checked ? 'cut' : 'auto' })
              }
            />
            <div className="cut-height-control">
              <label htmlFor="cut-height">Высота среза</label>
              <output htmlFor="cut-height" aria-live="polite">
                {formatCutHeight(options.cutHeight)} м
              </output>
              <input
                id="cut-height"
                type="range"
                min={MIN_CUT_HEIGHT}
                max={MAX_CUT_HEIGHT}
                step={CUT_HEIGHT_STEP}
                value={options.cutHeight}
                disabled={disabled}
                aria-label="Высота среза"
                onChange={(event) =>
                  onChange({
                    ...options,
                    mode: 'cut',
                    cutHeight: event.currentTarget.valueAsNumber,
                  })
                }
              />
            </div>
          </div>
        </details>
      </FloatingPanel>
    </div>
  );
}
