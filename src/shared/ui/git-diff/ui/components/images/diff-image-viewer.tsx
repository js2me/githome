import { withPropsViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement, styleSize } from '@/shared/lib/solid/dom';
import { Minus, Plus, Xmark } from '@/shared/lib/solid/icons';
import {
  DiffImageViewerVM,
  MAX_SCALE,
  ZOOM_STEP,
} from '../../../model/image-viewer';
import { ImagePinToggle } from './discussions/image-pin-toggle';
import { ImagePins } from './discussions/image-pins';
import { ImageMix } from './image-mix';
import { ImageModes } from './image-modes';
import { ImageStage } from './image-stage';

const toolButton =
  'grid h-9 min-w-9 place-items-center rounded-md px-2 text-sm font-semibold hover:bg-canvas-muted focus-visible:outline-2 focus-visible:outline-accent-blue disabled:opacity-40';
export const DiffImageViewer = withPropsViewModel(
  DiffImageViewerVM,
  ({ model }) => {
    return (
      <dialog
        ref={(element) => bindElement(element, () => model.dialogRef)}
        aria-label={model.payload.title}
        onClose={model.payload.onClose}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        class="diff-image-dialog fixed inset-0 m-auto h-[calc(100dvh-1rem)] max-h-none w-[calc(100%-1rem)] max-w-none overflow-hidden rounded-xl border border-border-default bg-canvas-overlay p-0 text-fg-default shadow-2xl backdrop:bg-black/70 sm:h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)]"
      >
        <div class="flex h-full flex-col">
          <header class="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-border-default border-b px-3 py-2">
            <h2
              title={model.payload.title}
              class="min-w-0 flex-1 basis-44 truncate font-semibold text-sm"
            >
              {model.payload.title}
            </h2>
            <Show
              when={
                model.payload.annotations?.canCreate &&
                model.payload.annotations
              }
            >
              {(annotations) => <ImagePinToggle annotations={annotations()} />}
            </Show>
            <div class="diff-image-zoom flex items-center gap-1">
              <button
                type="button"
                class={toolButton}
                aria-label={t('diff.zoomOut')}
                title={t('diff.zoomOut')}
                disabled={model.scale <= model.fitScale}
                onClick={() => model.changeScale(model.scale / ZOOM_STEP)}
              >
                <Minus className="size-4" aria-hidden="true" />
              </button>
              <output
                aria-label={t('diff.zoom')}
                class="min-w-12 text-center text-xs tabular-nums"
              >
                {Math.round(model.scale * 100)}%
              </output>
              <button
                type="button"
                class={toolButton}
                aria-label={t('diff.zoomIn')}
                title={t('diff.zoomIn')}
                disabled={!model.size.width || model.scale >= MAX_SCALE}
                onClick={() => model.changeScale(model.scale * ZOOM_STEP)}
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                class={toolButton}
                onClick={() => model.changeScale(null)}
              >
                {t('diff.fitToView')}
              </button>
              <button
                type="button"
                class={toolButton}
                aria-label={t('diff.actualSize')}
                title={t('diff.actualSize')}
                onClick={() => model.changeScale(1)}
              >
                1:1
              </button>
              <button
                type="button"
                class={toolButton}
                aria-label={t('diff.closeImage')}
                title={t('common.close')}
                onClick={() => model.dialogRef.current?.close()}
              >
                <Xmark className="size-5" aria-hidden="true" />
              </button>
            </div>
          </header>
          <Show when={model.payload.comparison}>
            {(comparison) => <ImageModes comparison={comparison()} />}
          </Show>
          <div
            ref={(element) => bindElement(element, () => model.viewportRef)}
            role="region"
            aria-label={t('diff.imageViewport')}
            tabIndex={0}
            class="min-h-0 flex-1 overflow-auto overscroll-contain bg-canvas-subtle focus-visible:outline-2 focus-visible:outline-accent-blue focus-visible:-outline-offset-2"
          >
            <div
              class={`flex min-h-full w-max min-w-full ${model.canPan ? 'cursor-grab active:cursor-grabbing' : ''}`}
              onPointerDown={model.startDrag}
              onPointerMove={model.moveDrag}
              onLostPointerCapture={model.endDrag}
            >
              <div
                ref={(element) => bindElement(element, () => model.imageRef)}
                class="relative m-auto block max-w-none shrink-0 select-none"
                style={{
                  width: styleSize(model.size.width * model.scale),
                  height: styleSize(model.size.height * model.scale),
                }}
              >
                <Show
                  when={model.payload.comparison}
                  fallback={
                    <img
                      src={model.payload.url}
                      alt={model.payload.title}
                      draggable={false}
                      class="diff-image-grid block size-full max-w-none"
                      onLoad={({ currentTarget }) =>
                        model.setSize({
                          width: currentTarget.naturalWidth,
                          height: currentTarget.naturalHeight,
                        })
                      }
                    />
                  }
                >
                  {(comparison) => (
                    <ImageStage
                      comparison={comparison()}
                      canPan={model.canPan}
                    />
                  )}
                </Show>
                <Show when={model.payload.annotations}>
                  {(annotations) => (
                    <ImagePins
                      annotations={annotations()}
                      style={{ position: 'absolute', inset: 0 }}
                    />
                  )}
                </Show>
              </div>
            </div>
          </div>
          <Show when={model.payload.comparison}>
            {(comparison) => <ImageMix comparison={comparison()} />}
          </Show>
        </div>
      </dialog>
    );
  },
);
