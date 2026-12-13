import type { KitchenCounterHeight } from '../model/kitchen-types.ts';
import { Select, type SelectOption } from './ui/Select.tsx';
import './kitchen-controls.css';

export interface KitchenControlsProps {
  height: KitchenCounterHeight;
  disabled: boolean;
  onChange(height: KitchenCounterHeight): void;
}

const HEIGHT_OPTIONS: readonly SelectOption[] = [
  { value: '0.9', label: '900 мм' },
  { value: '0.95', label: '950 мм' },
  { value: '1', label: '1000 мм' },
];

export function KitchenControls({ height, disabled, onChange }: KitchenControlsProps) {
  return (
    <details className={`kitchen-controls${disabled ? ' is-disabled' : ''}`}>
      <summary>Кухня</summary>
      <div className="kitchen-controls-content">
        <Select
          id="kitchen-height"
          label="Высота столешницы"
          options={HEIGHT_OPTIONS}
          value={String(height)}
          disabled={disabled}
          onValueChange={(value) => {
            const selected = Number(value);
            if (selected === 0.9 || selected === 0.95 || selected === 1) onChange(selected);
          }}
        />
        <p className="kitchen-controls-note">Выбор сохраняется</p>
      </div>
    </details>
  );
}
