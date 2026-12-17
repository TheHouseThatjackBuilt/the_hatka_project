# Архитектура проекта

Статический сайт на React, TypeScript, Vite, React Three Fiber и three.js.
Node 24.x для разработки и CI. [Версии и команды](../../package.json) ·
[Правила работы](../../AGENTS.md) · [Текущее состояние](current-state.md).

## Поток данных

1. В Node `src/modeling/build-apartment.ts` собирает плоскую модель.
   `scripts/build-model.ts` пишет JSON и экспорты. Общие типы, преобразования
   и проверка данных находятся в `src/model/`.
2. `src/App.tsx` хранит настройки. `useApartmentViewer` загружает и валидирует
   JSON, после запуска импортирует `src/viewer/index.tsx`. GLB доступен отдельно.
3. `createViewer` владеет canvas, renderer и ручной камерой. `createRoot` связывает
   их с `ApartmentScene`. R3F рисует по запросу. Команды UI и обновление
   параметров идут через `ViewerHandle`, события возвращаются через хук.

## Где искать детали

| Задача                                              | Точки входа                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------ |
| [Запуск, настройки и UI](ui.md)                     | `App.tsx`, `hooks/useApartmentViewer.ts`, `components/`                        |
| [Сцена, срез и ресурсы](scene.md)                   | `viewer/index.tsx`, `ApartmentScene.tsx`, `wall-cut.ts`                        |
| [Камера, жесты и подписи](camera.md)                | `camera.ts`, `controls.ts`, `labels.ts`                                        |
| [Свет, материалы и производительность](graphics.md) | `performance.ts`, `room-light.tsx`, `room-surfaces.ts`                         |
| [Редактор предметов](editor.md)                     | `editor.ts`, `ObjectEditor.tsx`, `ObjectHighlight.tsx`                         |
| [Измерения и выбор](measurements.md)                | `modeling/measurements.ts`, `viewer/measurements.ts`, `measurement-picking.ts` |
| [План, генератор и экспорт](model.md)               | `modeling/plan.ts`, `core/builder.ts`, `rooms/`, `export/`                     |
| [Двери, стекло и пол](finishes.md)                  | `shell/doors.ts`, `modeling/flooring.ts`, `flooring-material.ts`               |

## Сборка и публикация

`npm run build` сверяет экспорты без записи, проверяет типы и собирает `dist/`.
`.gitattributes` закрепляет LF. На Node 22.23.2 ранее воспроизводилось расхождение GLB при проверке. Используй Node 24.x.
Значение `base: './'` в Vite позволяет размещение
в подкаталоге. [GitHub Pages](../../.github/workflows/deploy-pages.yml) запускает
тесты и сборку при push в `main` и `feature/render-stage-1` (или вручную),
публикуя `main` в корень сайта и `feature/render-stage-1` в `/preview/`.

[История проверок](validation-history.md) относится к конкретным запускам.
Основания миграций описаны в планах [TypeScript](../../docs/typescript-migration-plan.md)
и [R3F](../../docs/r3f-viewer-migration-plan.md). Перестройка генератора из
[старого бэклога](../../docs/room-rework-backlog.md) отложена.
