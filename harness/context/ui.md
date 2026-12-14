# Интерфейс и запуск

[Карта архитектуры](architecture.md) · [Текущее состояние](current-state.md)

`src/main.tsx` монтирует React в StrictMode. `src/App.tsx` хранит настройки
просмотра и соединяет компоненты панели, области просмотра и нижних кнопок.
Основной экран использует тёмную `.hatka-theme` с локальным IBM Plex Sans.
Canvas занимает весь экран под UI; CSS grid размещает header 48 px,
группы вида/настроек слева, камеру справа, статус и раскрываемую справку снизу.
На узких экранах контролы становятся горизонтальными, измерения — нижней
прокручиваемой панелью; короткое горизонтальное окно сохраняет боковую раскладку.
События проходят к canvas только через свободные участки интерфейса.
`ViewerHelp` показывает краткую справку на 4 секунды после готовности сцены.
Отдельный флаг `hatka:viewer-help-seen:v1` в localStorage предотвращает повторный
автопоказ; при ошибке хранилища используется память страницы. Ручная справка
открывается кнопкой «Управление» без таймера, закрывается кнопкой или Escape.
Таймер и обработчик клавиатуры очищаются при unmount, включая повтор эффектов StrictMode.
React управляет интерфейсом и сценой R3F; внешний контракт остаётся через
`ViewerHandle` из `src/viewer/types.ts`.

Пользователь согласовал ширину панели измерений 288 px и исключение из лимита
20% для открытых измерений. При 1440×900 допустимы 34,6% с открытой панелью.
[Приёмка адаптивности](../../docs/viewer-responsive-validation.md).

## Компоненты и тема

Параметр `?ui=foundations` открывает отдельный экран R1:
`src/design-system/FoundationsPreview.tsx` загружается через React.lazy вместо
App. Его CSS ограничен `.hatka-theme` и `.foundations`, шрифты IBM Plex Sans
400/500 хранятся локально с лицензией. Vite выделяет demo и стили в отдельные
chunks, копирует WOFF2 и лицензию в assets. Шрифты, токены и подключённые
примитивы теперь общие с основным просмотрщиком; CSS самого demo остаётся отдельным.
Ссылка «К квартире» выполняет полную навигацию с BASE_URL.

`src/components/ui/` содержит Button, IconButton, FloatingPanel, StatusBadge
и управляемый Toggle на native checkbox, SegmentedControl на radio group,
собственный Select и Tooltip. CSS ограничен `.hatka-theme` и использует токены.
Select/Tooltip создают portal со своей темой; Select сохраняет фокус на trigger
через aria-activedescendant, Tooltip передаёт aria-describedby через render prop.
Примитивы используются в Toolbar/Footer, MeasurementPanel и на demo.

## Настройки и загрузка

`ViewerToolbar.tsx` выводит основной переключатель вида `Авто` / `Полный` / `Сверху`
(`PRIMARY_VIEW_MODES`), выбор профиля графики (`PERFORMANCE_OPTIONS`: «Лёгкий»,
«Стандарт», «Максимум»), тумблер «Автозапуск» и прячет ручной горизонтальный срез
(`'cut'`, ползунок `0,30–2,70 м` и тумблер «По высоте») в раскрываемый блок
`<details class="manual-cut">` «Ручной срез» внизу панели настроек.
При `status === 'setup'` панель инструментов и футер не монтируются, а
`ViewerViewport.tsx` показывает стартовую карточку настройки графики
(`.launch-overlay` / `.launch-card`) с выбором профиля, тумблером
«Запускать автоматически» и кнопкой «Открыть сцену». `ViewerFooter.tsx` выводит
в `#ap-state` строку `Автосрез · <комната>` (через `focusRoomLabel`) в режиме
`'auto'`, текущую высоту в `'cut'` или `MODE_TEXT[mode]` в остальных режимах.
MeasurementPanel отделяет прокручиваемые данные от заголовка, инструментов
и действий; основания размеров раскрываются через details. Закрытие панели
возвращает фокус на кнопку «Размеры». Select закрывает portal, когда прокрутка
контейнера полностью скрывает его trigger.

`src/viewer/launch-options.ts` (`readLaunchPreferences`, `writeGraphicsProfile`,
`writeAutoLaunch`) читает и сохраняет в localStorage профиль графики
(`hatka:graphics-profile:v1`, по умолчанию `'balanced'`) и флаг автозапуска
(`hatka:auto-launch:v1`, по умолчанию `false`), возвращая значения по умолчанию
при ошибке `getItem`. Сам доступ к `localStorage` в `defaultStorage` выполняется
до `try` и может вызвать `SecurityError`. `App.tsx` инициализирует `launched` из `autoLaunch`
и синхронизирует профиль и автозапуск между стартовой карточкой и панелью
инструментов.

`src/hooks/useApartmentViewer.ts` при монтировании сразу запускает фоновую
предзагрузку `model.json` и проверку `parseApartmentModel` (`prefetchRef`), не
создавая WebGL-контекст, пока `launched === false` (`status === 'setup'`). После
запуска (`launched === true`) хук дожидается предзагрузки (или загружает модель),
динамически импортирует `src/viewer/index.tsx`, передаёт актуальные настройки в
`createViewer`, хранит handle в ref и возвращает `status`
(`'setup' | 'loading' | 'ready' | 'error'`), `loadingStage` (через callback
`onLoadingStage`), `errorMessage` и `focusRoomLabel` (через callback
`onFocusRoomChange`). Изменения настроек идут через `setOptions`, без
пересоздания просмотрщика. Cleanup отменяет загрузку через AbortController и
вызывает `dispose`.

Модель загружается по пути с `import.meta.env.BASE_URL`; этот же префикс
используется для скачивания GLB. Просмотрщик строит сцену из JSON, GLB служит
отдельным экспортом. `vite.config.ts` задаёт относительный `base: './'` для
публикации в подкаталоге. Ресурсы сайта загружаются со своего сервера.

Подробнее о [прогреве сцены](scene.md) и [редакторе](editor.md).
