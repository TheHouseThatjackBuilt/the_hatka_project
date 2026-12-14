# Сцена, срез и ресурсы

[Карта архитектуры](architecture.md) · [Текущее состояние](current-state.md)

## Создание сцены и автосрез

- `src/viewer/index.tsx`: создание скрытого `canvas` (`opacity: 0`), `WebGLRenderer`,
  конфигурация R3F root (`createRoot(canvas)` без дублирующего внутреннего
  `<StrictMode>` — единственный `<StrictMode>` находится в `src/main.tsx`),
  `ResizeObserver`, `ready`/`error` callbacks и общий `dispose`. Функция
  `warmupAndRender` на старте, при смене `performanceProfile` или при входе/выходе
  из интерьера с включённым `localLights` рендерит дерево сцены, компилирует
  видимые материалы активных слоёв через `compileVisibleSceneAsync`
  (`renderer.compileAsync`), переводит `frameloop` в `'demand'`, выполняет кадр
  с запеканием теней и обновляет этапы `onLoadingStage` («Подготовка геометрии…»,
  «Компиляция шейдеров…», «Запекание теней и света…»), после чего показывает
  `canvas` (`opacity: 1`). В `ViewerFrame` после шага камеры (`onAfterCameraFrame`)
  вызывается `syncAutoCut(true)`, который пересчитывает `evaluateAutoWallCut`,
  обновляет `onFocusRoomChange` и при изменении `AutoCutState.key` императивно
  применяет срез через `autoCutControllerRef.current?.applyAutoCut(autoCut)`
  без React-ререндера сцены.
- `ApartmentScene.tsx`: декларативный свет (один `hemisphereLight`, `RoomLight`
  и один `directionalLight` `"sunlight"` с `shadow.autoUpdate = false`, без
  отдельных обзорных точечных источников), общие геометрии, материалы, группы
  деталей, отсечение через `partEffectiveCut`, поверхности срезов `cutCaps`.
  Все детали из `CLIPPED_GROUPS` (`walls`, `windows`, `doors`, `furniture`,
  кроме мягкой геометрии `Cloth` у дивана) постоянно используют кортеж из одной
  плоскости (`NUM_CLIPPING_PLANES = 1`): `autoClippingPlane` (`0,30 м`),
  `clippingPlane` или `standingClippingPlane` (`UNCLIPPED_CUT_HEIGHT = 10 м`),
  что исключает перекомпиляцию шейдеров при срезе и восстановлении стен.
  Контроллер `SceneAutoCutController` (`autoCutControllerRef.current.applyAutoCut`)
  при движении камеры в `'auto'` без ререндера React обновляет `mesh.visible`,
  `clippingPlanes`, заранее созданные для `'auto'` крышки в `cutCaps`
  (`autoCapMeshesRef`), LED-uniforms фартука (`ledUpdatersRef`), пересобирает
  батчи `InstancedMesh` (`batchPrimitives`) и помечает карту теней солнца
  (`sunlightRef.current.shadow.needsUpdate = true`).
  По умолчанию сцена сама применяет высоту кухни. Необязательный вход
  `presentation` принимает готовый снимок деталей с общей палитрой и назначениями пола.
  Пул и текстура пола остаются привязаны к базовой модели.
- `wall-cut.ts`: `buildWallCutIndex` строит индекс правил для стен, окон, дверей
  и настенной/пристенной мебели (`DOOR_SPECS`, `FURNITURE_SPECS`, привязка к
  ближайшей стене) без изменения формата модели; `evaluateAutoWallCut` в режиме
  `'auto'` определяет фокусную комнату (по `selectedObjectId` в редакторе или
  точке прицела `aim`, с пространственным гистерезисом `0,12 м` и возвратом с
  проходных зон `hall`/`entry` на `living` при `zoom < 1,35`) и с угловым
  гистерезисом решает, какие стены и привязанные к ним 1-к-1 объекты опускать
  до `0,30 м`, а какие обращённые к камере и дальние внешние стены оставлять
  на `2,70 м`.

- `instances.ts`: непрозрачные примитивы и крышки с совместимыми материалами
  отрисовываются группами через InstancedMesh. Индивидуальные mesh остаются
  в массиве для вписывания, контактных теней и выбора. Камера видит слой 0,
  луч измерений также проверяет слой 1. При изменении состава, позы или среза
  группы пересобираются. Cleanup возвращает исходные маски и освобождает
  буферы экземпляров, геометрия и материал заимствованы. Карту теней солнца
  обновляют изменения сцены и профиля, вращение камеры без смены среза её переиспользует.
- `cut-height.ts`: общий диапазон 0,30–2,70 м, шаг 0,05 м и нормализация;
  `AUTO_CUT_HEIGHT = 0,30 м`, `DEFAULT_CUT_HEIGHT = 1,05 м`,
  `UNCLIPPED_CUT_HEIGHT = 10 м`. В `'auto'` `effectiveCutHeight` возвращает
  `0,30 м`, в `'cut'` — сохранённые React `options.cutHeight`, в `'top'` —
  `1,05 м`; `'full'` отключает срез (группы из `CLIPPED_GROUPS` получают
  `standingClippingPlane` на `10 м`).
  Ползунок не двигает камеру; fit и picking читают актуальную высоту/состояние среза.
  Изменение ручной высоты очищает выбранные точки измерения, недоступные предметы
  исключаются из выбора. Reset камеры сохраняет высоту; перезагрузка сбрасывает.
- `scene-resources.ts`: `CLIPPED_GROUPS`, `partEffectiveCut` и пул общих
  ресурсов сцены (`clippingPlane`, `autoClippingPlane` на `0,30 м`,
  `standingClippingPlane` на `UNCLIPPED_CUT_HEIGHT = 10 м`) с ручным cleanup.

## Кадры и освобождение ресурсов

Отрисовка выполняется R3F по запросу; постоянного цикла нет. Изменения камеры,
настроек и размера инвалидируют root.

Камера помечена `manual`, чтобы R3F не менял её frustum при resize. Компонент
`ViewerFrame` обновляет камеру и DOM-подписи перед отрисовкой, пропускает
нулевые размеры и разрешает `ViewerHandle.ready` после подготовки первого
кадра. Загрузчик ждёт этот promise; ошибки fetch/import/валидации,
инициализации WebGL и границы React переводят его в прежнее состояние error.

Общий `dispose` идемпотентен: отключает ResizeObserver и DOM-обработчики,
удаляет подписи и SVG измерений, размонтирует R3F root, освобождает renderer и удаляет canvas.
R3F останавливает отрисовку root и очищает JSX-материалы и свет с shadow map;
общий пул освобождается cleanup-эффектом `ApartmentScene`. Внутренняя очистка
root и потеря WebGL-контекста отложены библиотекой на 500 мс, поэтому каждый
новый просмотрщик получает отдельный canvas. Это изолирует повторные mount
и Fast Refresh от очистки предыдущего экземпляра.

[Камера и подписи](camera.md) · [Свет и материалы](graphics.md) · [Интерфейс запуска](ui.md)
