import { Show, useContext } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Check, FileCode } from '@/shared/lib/solid/icons';
import { SuggestionActions } from '../model/context';

export function ReviewSuggestionLink(props: { noteId: number }) {
  const action = useContext(SuggestionActions);
  return (
    <Show when={action?.(props.noteId)}>
      {(current) => (
        <button
          type="button"
          class="gh-btn gh-btn-sm mt-1 max-w-full self-start"
          data-suggestions-for-note={props.noteId}
          aria-haspopup="dialog"
          onClick={() => current().open()}
        >
          {current().applied ? (
            <Check aria-hidden="true" />
          ) : (
            <FileCode aria-hidden="true" />
          )}
          {current().applied
            ? t('suggestions.applied')
            : current().count === 1
              ? t('suggestions.open')
              : t('suggestions.openMany', { count: current().count })}
        </button>
      )}
    </Show>
  );
}
