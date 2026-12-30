import { t } from '@/shared/lib/i18n';
import { MagnifierPlus } from '@/shared/lib/solid/icons';
import type { DiffImagePreview } from '../../../model/file-git-diff/content/images';
import {
  comparisonSize,
  type ImagePair,
  imageMetadata,
} from '../../../model/images/comparison';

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
  reviewUnit: 'before' | 'after';
  onError: (url: string) => void;
  onOpen: (url: string, title: string) => void;
  onRetry: () => void;
}) => {
  const imageWidth = () => {
    if (!props.pair || props.preview.status !== 'ready') return undefined;
    const { width, height } = comparisonSize(props.pair, 'swipe');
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
      {props.preview.status === 'ready' && (
        <span>{imageMetadata(props.preview)}</span>
      )}
      <div class="diff-image-preview">
        {props.preview.status === 'ready' ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={t('diff.openImage', {
              v1: props.label,
            })}
            title={t('diff.openImage2')}
            class="diff-image-grid relative flex size-full cursor-zoom-in items-center justify-center p-3 focus-visible:outline-2 focus-visible:outline-accent-blue focus-visible:-outline-offset-2"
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
              class="absolute right-2 bottom-2 rounded-md border border-border-default bg-canvas-overlay p-1.5 text-fg-default"
              aria-hidden="true"
            >
              <MagnifierPlus className="size-4" />
            </span>
          </button>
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
