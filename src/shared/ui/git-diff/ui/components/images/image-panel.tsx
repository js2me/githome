import { t } from '@/shared/lib/i18n';
import { MagnifierPlus } from '@/shared/lib/solid/icons';
import type { DiffImagePreview } from '../../../model/file-git-diff/content/images';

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
};
export const ImagePanel = (_props: {
  label: string;
  preview: DiffImagePreview;
  reviewUnit: 'before' | 'after';
  onError: (url: string) => void;
  onOpen: (url: string, title: string) => void;
}) => {
  return (
    <figure
      data-diff-review-unit={_props.reviewUnit}
      class="min-w-0 overflow-hidden rounded-md border border-[var(--diff-border)]"
    >
      <figcaption class="border-[var(--diff-border)] border-b px-3 py-2 font-semibold text-sm">
        {_props.label}
      </figcaption>
      <div class="flex h-56 items-center justify-center bg-canvas-subtle p-3 sm:h-72">
        {_props.preview.status === 'ready' ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={t('diff.openImage', {
              v1: _props.label,
            })}
            title={t('diff.openImage2')}
            class="relative flex size-full cursor-zoom-in items-center justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-accent-blue"
            onClick={() =>
              _props.preview.status === 'ready' &&
              _props.onOpen(
                _props.preview.url,
                `${_props.label} — ${_props.preview.path}`,
              )
            }
          >
            <img
              src={_props.preview.url}
              alt={`${_props.label} — ${_props.preview.path}`}
              class="max-h-full max-w-full object-contain"
              decoding="async"
              onError={() =>
                _props.preview.status === 'ready' &&
                _props.onError(_props.preview.url)
              }
            />
            <span
              class="absolute right-1 bottom-1 rounded-md border border-border-default bg-canvas-overlay p-1.5 text-fg-default"
              aria-hidden="true"
            >
              <MagnifierPlus className="size-4" />
            </span>
          </button>
        ) : (
          <span class="text-center text-fg-muted text-sm">
            {messages[_props.preview.status]}
          </span>
        )}
      </div>
    </figure>
  );
};
