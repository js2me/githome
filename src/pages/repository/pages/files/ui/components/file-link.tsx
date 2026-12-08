import { Link } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { t } from '@/shared/lib/i18n';

export const FileLink = observer(
  ({ url, clipboard }: { url: string; clipboard: ClipboardFeedback }) => {
    const { status } = clipboard;
    const feedback =
      status === 'copied'
        ? t('files.copied')
        : status === 'failed'
          ? t('files.copyFailed')
          : '';
    const label = t('common.copyLink');

    return (
      <div className="relative shrink-0">
        <button
          type="button"
          aria-label={label}
          title={label}
          className="glass-control inline-flex min-h-7 items-center gap-1.5 rounded-md px-2 font-medium text-xs [@media(pointer:coarse)]:min-h-11"
          onClick={() => void clipboard.copy(() => url)}
        >
          <Link className="size-4" aria-hidden="true" />
          {t('files.link')}
        </button>
        <span
          role="status"
          className={
            feedback
              ? 'glass-overlay pointer-events-none absolute start-0 top-full z-10 mt-1 w-max rounded-md px-2 py-1 text-fg-default text-xs'
              : 'sr-only'
          }
        >
          {feedback}
        </span>
      </div>
    );
  },
);
