import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';

export function AddToReview(props: {
  visible: boolean;
  disabled: boolean;
  pending: boolean;
  onClick: () => void;
}) {
  return (
    <Show when={props.visible}>
      <button
        type="button"
        data-add-to-review
        class="gh-btn gh-btn-sm"
        title={t('draftNote.addHint')}
        aria-busy={props.pending || undefined}
        disabled={props.disabled || props.pending}
        onClick={props.onClick}
      >
        {t(props.pending ? 'draftNote.saving' : 'draftNote.add')}
      </button>
    </Show>
  );
}
