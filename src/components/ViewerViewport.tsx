import { useId, type RefObject } from 'react';
import { Button } from './ui/Button.tsx';
import { Toggle } from './ui/Toggle.tsx';
import {
  PERFORMANCE_OPTIONS,
  PERFORMANCE_PROFILES,
  type PerformanceProfile,
} from '../viewer/performance.ts';
import type { ViewerStatus } from '../viewer/types.ts';

interface ViewerViewportProps {
  viewportRef: RefObject<HTMLDivElement | null>;
  labelsRef: RefObject<HTMLDivElement | null>;
  status: ViewerStatus;
  loadingStage: string | null;
  errorMessage: string | null;
  downloadUrl: string;
  performanceProfile: PerformanceProfile;
  autoLaunch: boolean;
  onPerformanceProfileChange: (profile: PerformanceProfile) => void;
  onAutoLaunchChange: (autoLaunch: boolean) => void;
  onLaunch: () => void;
}

export function ViewerViewport({
  viewportRef,
  labelsRef,
  status,
  loadingStage,
  errorMessage,
  downloadUrl,
  performanceProfile,
  autoLaunch,
  onPerformanceProfileChange,
  onAutoLaunchChange,
  onLaunch,
}: ViewerViewportProps) {
  const titleId = useId();
  const showLoadingOverlay = status === 'error' || status === 'loading' || loadingStage !== null;

  return (
    <>
      <section
        id="ap-scene"
        aria-label="3D-модель квартиры"
        aria-busy={status === 'loading' || loadingStage !== null}
      >
        <div
          className="ap-canvas-container"
          ref={viewportRef}
          role="img"
          aria-label="Вращаемая 3D-модель квартиры. Кухня-гостиная, кабинет, спальня, два санузла, гардеробная и балкон."
        />
        <div id="ap-room-labels" ref={labelsRef} aria-hidden="true" />
        {showLoadingOverlay && (
          <div id="ap-loading" role="status">
            {status === 'error' ? (
              <>
                <span>
                  Не удалось запустить 3D-просмотр. Попробуйте обновить страницу или скачать модель.
                </span>
                {errorMessage && <span className="ap-loading-detail">{errorMessage}</span>}
                <a className="hatka-button hatka-button--secondary" href={downloadUrl} download>
                  Скачать модель GLB
                </a>
              </>
            ) : (
              <span className="ap-loading-stage">{loadingStage ?? 'Загрузка 3D…'}</span>
            )}
          </div>
        )}
      </section>
      {status === 'setup' && (
        <div className="launch-overlay">
          <section className="hatka-panel launch-card" aria-labelledby={titleId}>
            <div className="launch-card-header">
              <h2 id={titleId}>Настройка графики перед запуском</h2>
              <p className="launch-card-subtitle">
                Выберите профиль рендеринга для вашего устройства. Параметры можно изменить позже в
                панели настроек.
              </p>
            </div>
            <div className="launch-presets" role="group" aria-label="Профиль графики">
              {PERFORMANCE_OPTIONS.map((option) => {
                const selected = performanceProfile === option.value;
                const profile = PERFORMANCE_PROFILES[option.value];
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    className={`launch-preset${selected ? ' is-selected' : ''}`}
                    onClick={() => onPerformanceProfileChange(option.value)}
                  >
                    <span className="launch-preset-title">{option.label}</span>
                    <span className="launch-preset-desc">{profile.description}</span>
                  </button>
                );
              })}
            </div>
            <div className="launch-card-footer">
              <Toggle
                label="Запускать автоматически"
                checked={autoLaunch}
                onCheckedChange={onAutoLaunchChange}
              />
              <Button variant="primary" className="launch-start-button" onClick={onLaunch}>
                Открыть сцену
              </Button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
