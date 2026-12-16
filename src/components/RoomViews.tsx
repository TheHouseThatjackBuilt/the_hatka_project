import {
  LIGHTING_OPTIONS,
  interiorRoom,
  stepView,
  type InteriorView,
  type Lighting,
} from '../viewer/interior.ts';
import { SegmentedControl } from './ui/SegmentedControl.tsx';
import { IconButton } from './ui/IconButton.tsx';
import { Select } from './ui/Select.tsx';
import './room-views.css';
export function RoomViews({
  view,
  onView,
  lighting,
  onLighting,
}: {
  view: InteriorView;
  onView: (view: InteriorView) => void;
  lighting: Lighting;
  onLighting: (value: Lighting) => void;
}) {
  const room = interiorRoom(view);
  const choices = room.shots.map(({ id, title }, i) => ({
    value: id,
    label: String(i + 1).padStart(2, '0') + '  ·  ' + title,
  }));
  const step = (delta: number) => onView(stepView(view, delta));
  return (
    <nav className="room-views" aria-label={room.label}>
      <div className="room-shots">
        <IconButton aria-label="Предыдущий ракурс" id="previous-view" onClick={() => step(-1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </IconButton>
        <Select
          label="Ракурс"
          value={view}
          options={choices}
          onValueChange={(value) => onView(value as InteriorView)}
        />
        <IconButton aria-label="Следующий ракурс" id="next-view" onClick={() => step(1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </IconButton>
      </div>
      <SegmentedControl
        size="sm"
        label="Освещение"
        options={room.value === 'front' ? LIGHTING_OPTIONS : LIGHTING_OPTIONS.slice(0, 2)}
        value={lighting}
        onValueChange={(v) => onLighting(v as Lighting)}
      />
    </nav>
  );
}
