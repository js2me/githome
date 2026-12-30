import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { MagnifierPlus } from '@/shared/lib/solid/icons';
import type { DiffImagePreview } from '../../../model/file-git-diff/content/images';
import {
  comparisonSize,
  type ImagePair,
  imageMetadata,
} from '../../../model/images/comparison';
import type { ImageAnnotations } from '../../../model/images/notes';
import { ImagePinToggle } from './discussions/image-pin-toggle';
import { ImagePins } from './discussions/image-pins';

const messages = {
  get missing() {
    return t('diff.fileDoesNotExist');
  },
  get unavailable() {
    return t('diff.previewUnavailable');
  },
  get loading() {
    return t('diff.loadingImage');
  },
  get error() {
    return t('diff.couldNotLoadTheImage');
  },
  get large() {
    return t('diff.imagesLarge');
  },
  get invalid() {
    return t('diff.imagesInvalid');
  },
  get lfs() {
    return t('diff.imagesLfs');
  },
  get offline() {
    return t('diff.imagesOffline');
  },
};
export const ImagePanel = (props: {
  label: string;
  preview: DiffImagePreview;
  pair?: ImagePair;
  annotations?: ImageAnnotations;
  reviewUnit: 'before' | 'after';
  onError: (url: string) => void;
  onOpen: (url: string, title: string) => void;
  onRetry: () => void;
}) => {
  const imageWidth = () => {
    if (props.preview.status !== 'ready') return undefined;
    const { width, height } = props.pair
      ? comparisonSize(props.pair, 'swipe')
      : props.preview;
    const own = props.preview.width;
    return `min(${own}px, ${(own / width) * 100}cqw, ${(own / height) * 100}cqh)`;
  };
  return (
    <figure
      data-diff-review-unit={props.reviewUnit}
      data-image-missing={props.preview.status === 'missing' ? '' : undefined}
      class="diff-image-panel min-w-0 overflow-hidden rounded-md border border-[var(--diff-border)]"
    >
      <figcaption>{props.label}</figcaption>
      <Show when={props.annotations?.canCreate && props.annotations}>
        {(annotations) => <ImagePinToggle annotations={annotations()} />}
      </Show>
      {props.preview.status === 'ready' && (
        <span>{imageMetadata(props.preview)}</span>
      )}
      <div class="diff-image-preview">
        {props.preview.status === 'ready' ? (
          <div class="diff-image-grid grid size-full place-items-center p-3">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={t('diff.openImage', {
                v1: props.label,
              })}
              title={t('diff.openImage2')}
              class="relative flex size-full cursor-zoom-in items-center justify-center focus-visible:outline-2 focus-visible:outline-accent-blue focus-visible:-outline-offset-2"
              onClick={() =>
                props.preview.status === 'ready' &&
                props.onOpen(
                  props.preview.url,
                  `${props.label} — ${props.preview.path}`,
                )
              }
            >
              <img
                src={props.preview.url}
                alt={`${props.label} — ${props.preview.path}`}
                class="max-h-full max-w-full object-contain"
                style={{ width: imageWidth() }}
                decoding="async"
                onError={() =>
                  props.preview.status === 'ready' &&
                  props.onError(props.preview.url)
                }
              />
              <span
                class="absolute -right-1 -bottom-1 rounded-md border border-border-default bg-canvas-overlay p-1.5 text-fg-default"
                aria-hidden="true"
              >
                <MagnifierPlus className="size-4" />
              </span>
            </button>
            <Show when={props.annotations}>
              {(annotations) => (
                <ImagePins
                  annotations={annotations()}
                  style={{
                    width: imageWidth(),
                    'aspect-ratio': `${annotations().size.width} / ${annotations().size.height}`,
                  }}
                />
              )}
            </Show>
          </div>
        ) : (
          <span
            class="flex flex-col items-center gap-2 p-3 text-center text-fg-muted text-sm"
            role="status"
          >
            {messages[props.preview.status]}
            {(props.preview.status === 'error' ||
              props.preview.status === 'offline') && (
              <button
                type="button"
                class="rounded-md border border-border-default bg-canvas-overlay px-3 py-1.5 text-fg-default hover:bg-canvas-muted"
                onClick={() => props.onRetry()}
              >
                {t('common.retry')}
              </button>
            )}
          </span>
        )}
      </div>
    </figure>
  );
};
