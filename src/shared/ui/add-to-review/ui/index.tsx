import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ResolveReply } from './components/resolve-reply';

export function AddToReview(props: {
  visible: boolean;
  disabled: boolean;
  pending: boolean;
  onClick: () => void;
  onResolve?: () => void;
  onView?: () => void;
}) {
  const options = () => !props.onView && props.onResolve;
  return (
    <Show when={props.visible}>
      <div class="inline-flex min-w-0" data-draft-actions>
        <button
          type="button"
          data-add-to-review={props.onView ? undefined : ''}
          data-view-draft={props.onView ? '' : undefined}
          class="gh-btn gh-btn-sm"
          classList={{ 'rounded-e-none': !!options() }}
          title={t(
            props.onView ? 'draftNote.existingHint' : 'draftNote.addHint',
          )}
          aria-busy={props.pending || undefined}
          disabled={(!props.onView && props.disabled) || props.pending}
          onClick={() => (props.onView ?? props.onClick)()}
        >
          {t(
            props.pending
              ? 'draftNote.saving'
              : props.onView
                ? 'draftNote.existing'
                : 'draftNote.add',
          )}
        </button>
        <Show when={options()} keyed>
          {(resolve) => (
            <ResolveReply
              disabled={props.disabled || props.pending}
              onResolve={resolve}
            />
          )}
        </Show>
      </div>
    </Show>
  );
}
