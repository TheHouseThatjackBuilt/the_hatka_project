import { memo, useLayoutEffect, useRef, useState } from 'react';
import {
  ROOMS,
  initialEditor,
  focusObject,
  obstruction,
  paint,
  palette,
  type EditorObject,
  type RoomId,
} from '../viewer/editor.ts';
import type { ViewerOptions } from '../viewer/types.ts';
import { ObjectThumbnail } from './ObjectThumbnail.tsx';
import { Button } from './ui/Button.tsx';
import { IconButton } from './ui/IconButton.tsx';
import { Select } from './ui/Select.tsx';
import './object-editor.css';

interface Props {
  objects: EditorObject[];
  options: ViewerOptions;
  room: RoomId;
  onRoom: (room: RoomId) => void;
  onChange: (options: ViewerOptions) => void;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}
const glyphs = {
  close: 'M6 6l12 12M6 18L18 6',
  back: 'M15 5l-7 7 7 7',
  hide: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  show: 'M3 3l18 18 M9.5 5.4A9 9 0 0 1 12 5c6 0 10 7 10 7l-2.8 3.6 M16 18c-1 .6-2.6 1-4 1C6 19 2 12 2 12l3.1-4 M9 10a3 3 0 0 0 4 4',
  focus: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  reset: 'M4 10V4m0 6h6 M4.5 9.5a8 8 0 1 1 .5 6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',
  check: 'M5 12l5 5 9-10',
};
function Icon({ name }: { name: keyof typeof glyphs }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d={glyphs[name]} />
    </svg>
  );
}
const mm = (v: number) => Math.round(v * 1000).toLocaleString('ru-RU');
function dimensions({ target: { size, diameter } }: EditorObject) {
  return diameter
    ? [
        ['Диаметр', mm(diameter)],
        ['Высота', mm(size[1])],
      ]
    : [
        ['Ширина', mm(size[0])],
        ['Глубина', mm(size[2])],
        ['Высота', mm(size[1])],
      ];
}
const Preview = memo(function Preview({ item, color }: { item: EditorObject; color?: string }) {
  const colors = { ...item.colors };
  if (color && item.slot) for (const key of item.slot.materials) colors[key] = color;
  return (
    <span className="editor-preview">
      <ObjectThumbnail parts={item.parts} colors={colors} />
    </span>
  );
});
export function ObjectEditor({
  objects,
  room,
  options,
  onRoom,
  onChange,
  onSelect,
  onClose,
}: Props) {
  const state = options.editor ?? initialEditor;
  const [query, setQuery] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const lastRow = useRef<string | null>(null);
  const selected = objects.find((o) => o.id === state.selected);
  const changed = (id: string) => !!state.colors[id] || state.hidden.includes(id);
  const count = objects.filter((o) => changed(o.id)).length;
  const inRoom = objects.filter((item) => item.room === room);
  const rows = inRoom.filter(
    (o) =>
      (!changedOnly || changed(o.id)) && o.label.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const status = selected && obstruction(selected, options);
  const slot = selected && palette(selected);
  const shade = selected && state.colors[selected.id];
  const current = slot?.choices.find(([, value]) => value === shade)?.[0] ?? 'Исходный';
  function apply(next: typeof state) {
    onChange({ ...options, editor: next });
  }
  function toggle(id: string) {
    apply({
      ...state,
      hidden: state.hidden.includes(id)
        ? state.hidden.filter((key) => key !== id)
        : [...state.hidden, id],
      focus: undefined,
    });
  }
  function resetItem(id: string) {
    apply({
      ...paint(state, [id]),
      hidden: state.hidden.filter((key) => key !== id),
      focus: undefined,
    });
  }
  useLayoutEffect(() => {
    setQuery('');
    setChangedOnly(false);
  }, [room]);
  useLayoutEffect(() => {
    if (selected) {
      lastRow.current = selected.id;
      if (document.activeElement === document.body) back.current?.focus({ preventScroll: true });
    } else if (lastRow.current) {
      const row = list.current?.querySelector<HTMLButtonElement>(
        `[data-item="${lastRow.current}"]`,
      );
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: 'nearest' });
      lastRow.current = null;
    }
  }, [selected?.id]);
  return (
    <aside
      id="object-editor"
      className="measurement-panel editor-panel"
      aria-label="Редактор предметов"
    >
      <div className="editor-head">
        {selected ? (
          <Button ref={back} size="sm" variant="ghost" onClick={() => onSelect(null)}>
            <Icon name="back" />К списку
          </Button>
        ) : (
          <h2>Редактор</h2>
        )}
        <IconButton variant="ghost" size="sm" aria-label="Закрыть редактор" onClick={onClose}>
          <Icon name="close" />
        </IconButton>
      </div>
      {selected ? (
        <div className="editor-detail" key={selected.id}>
          <div className="editor-intro">
            <Preview item={selected} color={shade} />
            <div>
              <span className="editor-small">{ROOMS.find((r) => r.id === room)?.label}</span>
              <h3 aria-live="polite">{selected.label}</h3>
              {status && <span className="editor-alert">{status}</span>}
            </div>
          </div>
          <div className="editor-actions">
            <Button size="sm" onClick={() => onChange(focusObject(options, selected))}>
              <Icon name="focus" />
              {status ? 'Показать и найти' : 'В фокус'}
            </Button>
            <Button size="sm" onClick={() => toggle(selected.id)}>
              <Icon name={state.hidden.includes(selected.id) ? 'show' : 'hide'} />
              {state.hidden.includes(selected.id) ? 'Показать' : 'Скрыть'}
            </Button>
          </div>
          {slot && (
            <section className="editor-finish">
              <div className="editor-line">
                <strong>{slot.label}</strong>
                <span>{current}</span>
              </div>
              <div className="editor-swatches" role="group" aria-label={slot.label}>
                {slot.choices.map(([label, value], index) => {
                  const active = index === 0 ? !shade : shade === value;
                  return (
                    <button
                      type="button"
                      key={label}
                      title={label}
                      aria-label={label}
                      aria-pressed={active}
                      style={{ backgroundColor: value }}
                      onClick={() => apply(paint(state, [selected.id], index ? value : undefined))}
                    >
                      {active && <Icon name="check" />}
                    </button>
                  );
                })}
              </div>
              {selected.slot?.family && (
                <Button
                  size="sm"
                  onClick={() =>
                    apply(
                      paint(
                        state,
                        objects
                          .filter((o) => o.slot?.family === selected.slot?.family)
                          .map((o) => o.id),
                        shade,
                      ),
                    )
                  }
                >
                  {shade ? 'Применить' : 'Сбросить'} · {selected.slot.family}
                </Button>
              )}
            </section>
          )}
          <div className="editor-line">
            <strong>Размеры</strong>
            <span>мм</span>
          </div>
          <dl>
            {dimensions(selected).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <details>
            <summary>Основания размеров</summary>
            <p>
              На плане — {selected.target.planSource}. Высота — {selected.target.heightSource}.
            </p>
          </details>
          {changed(selected.id) && (
            <Button size="sm" variant="ghost" onClick={() => resetItem(selected.id)}>
              <Icon name="reset" />
              Вернуть исходный вид
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="editor-filters">
            <Select
              label="Помещение"
              value={room}
              options={ROOMS.map((r) => ({ value: r.id, label: r.label }))}
              onValueChange={(v) => onRoom(v as RoomId)}
            />
            <label className="editor-search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="Поиск предметов в комнате"
                placeholder="Поиск"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && query) {
                    e.preventDefault();
                    setQuery('');
                  }
                }}
              />
            </label>
          </div>
          <div className="editor-scroll" ref={list} key={room}>
            <div className="editor-line">
              <strong>Предметы · {rows.length}</strong>
              <button
                type="button"
                aria-pressed={changedOnly}
                onClick={() => setChangedOnly(!changedOnly)}
              >
                Изменённые
              </button>
            </div>
            {!options.furnitureVisible && (
              <Button size="sm" onClick={() => onChange({ ...options, furnitureVisible: true })}>
                Показать мебель
              </Button>
            )}
            {rows.map((item) => {
              const reason = obstruction(item, options);
              const hidden = state.hidden.includes(item.id);
              return (
                <div key={item.id} className="editor-row" data-hidden={hidden}>
                  <button
                    type="button"
                    className="editor-item"
                    data-item={item.id}
                    onClick={() => onSelect(item.id)}
                  >
                    <Preview item={item} color={state.colors[item.id]} />
                    <span>
                      {item.label}
                      <small>
                        {reason ??
                          (state.colors[item.id]
                            ? 'Изменён цвет'
                            : item.target.diameter
                              ? 'Ø ' + mm(item.target.diameter) + ' мм'
                              : mm(item.target.size[0]) + ' × ' + mm(item.target.size[2]) + ' мм')}
                      </small>
                    </span>
                  </button>
                  <IconButton
                    size="sm"
                    variant="ghost"
                    aria-label={(hidden ? 'Показать ' : 'Скрыть ') + item.label}
                    onClick={() => toggle(item.id)}
                  >
                    <Icon name={hidden ? 'show' : 'hide'} />
                  </IconButton>
                </div>
              );
            })}
            {!rows.length && (
              <p>
                {query
                  ? 'Ничего не найдено'
                  : changedOnly
                    ? 'В этой комнате нет изменений'
                    : 'Нет доступных предметов'}
              </p>
            )}
          </div>
        </>
      )}
      <div className="editor-bottom">
        <span>
          {count
            ? 'Изменений · ' + count
            : selected
              ? 'Изменения действуют до перезагрузки'
              : 'Выберите предмет в списке или на плане'}
          {count > 0 && <small>До перезагрузки</small>}
        </span>
        {count > 0 && (
          <Button
            size="sm"
            onClick={() => apply({ ...initialEditor, active: true, selected: state.selected })}
          >
            Сбросить всё
          </Button>
        )}
      </div>
    </aside>
  );
}
