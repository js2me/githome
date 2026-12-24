import { createMemo } from 'solid-js';
import type { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { t } from '@/shared/lib/i18n';
import { Link } from '@/shared/lib/solid/icons';
export const FileLink = (props: {
  url: string;
  clipboard: ClipboardFeedback;
}) => {
  const feedback = createMemo(() =>
    props.clipboard.status === 'copied'
      ? t('files.copied')
      : props.clipboard.status === 'failed'
        ? t('files.copyFailed')
        : '',
  );
  const label = createMemo(() => t('common.copyLink'));
  return (
    <div class="relative shrink-0">
      <button
        type="button"
        aria-label={label()}
        title={label()}
        class="glass-control inline-flex min-h-7 items-center gap-1.5 rounded-md px-2 font-medium text-xs [@media(pointer:coarse)]:min-h-11"
        onClick={() => void props.clipboard.copy(() => props.url)}
      >
        <Link className="size-4" aria-hidden="true" />
        {t('files.link')}
      </button>
      <span
        role="status"
        class={
          feedback()
            ? 'glass-overlay pointer-events-none absolute start-0 top-full z-10 mt-1 w-max rounded-md px-2 py-1 text-fg-default text-xs'
            : 'sr-only'
        }
      >
        {feedback()}
      </span>
    </div>
  );
};
