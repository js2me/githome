import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import type { DraftNote } from '@/shared/api/gitlab/endpoints/merge-requests/notes/drafts';
import { t } from '@/shared/lib/i18n';
import { InternalNoteLabel } from '@/shared/ui/internal-note-label/ui';
import { DraftDialogVM } from '../../../model/draft-review/dialog';

export function ReviewPreview(props: { notes: readonly DraftNote[] }) {
  const model = useViewModel(DraftDialogVM);
  return (
    <ul
      class="mb-3 divide-y divide-border-default border-border-default border-y"
      data-draft-preview
    >
      <For each={props.notes}>
        {(note) => (
          <li class="py-2">
            <p class="gh-hint mb-1">
              {model.describe(note)}
              {note.resolve_discussion && ` · ${t('draftReview.resolves')}`}
            </p>
            {model.internalReply(note) && <InternalNoteLabel reply />}
            <p class="whitespace-pre-wrap">{note.note}</p>
          </li>
        )}
      </For>
    </ul>
  );
}
