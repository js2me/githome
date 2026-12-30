import type { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { t } from '@/shared/lib/i18n';
import { Link } from '@/shared/lib/solid/icons';
export const FileLink = (props: {
  url: string;
  clipboard: ClipboardFeedback;
  selection?: string;
  copySelection?: () => void;
}) => {
  const feedback = () =>
    props.clipboard.status === 'copied'
      ? t('files.copied')
      : props.clipboard.status === 'failed'
        ? t('files.copyFailed')
        : '';
  const label = () =>
    props.selection?.includes('–')
      ? t('files.copyLineRange', { range: props.selection })
      : props.selection
        ? t('files.copyLineLink', { line: props.selection })
        : t('common.copyLink');
  return (
    <div class="relative shrink-0">
      <button
        type="button"
        aria-label={label()}
        title={label()}
        class="gh-btn gh-btn-sm gh-btn-quiet repository-header-action"
        onClick={() =>
          props.copySelection
            ? props.copySelection()
            : void props.clipboard.copy(() => props.url)
        }
      >
        <Link className="size-4" aria-hidden="true" />
        <span class="repository-action-label">
          {props.selection ? `L${props.selection}` : t('files.link')}
        </span>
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
