import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { reviewCommands } from '../../../model/draft-review/commands';
import { DraftDialogVM } from '../../../model/draft-review/dialog';

export function ReviewConfirmation() {
  const model = useViewModel(DraftDialogVM);
  return (
    <Show when={model.prompt} keyed>
      {(change) => {
        const discard = change.type === 'discard';
        const remove = change.type === 'delete';
        const all = change.type === 'publishAll';
        const text = discard ? '' : all ? change.summary : change.original.note;
        const commands = reviewCommands(change);
        const title = () =>
          t(
            discard
              ? 'management.discardTitle'
              : remove
                ? 'draftReview.delete'
                : all
                  ? 'draftReview.confirmAll'
                  : 'draftReview.confirmOne',
          );
        return (
          <ConfirmDialog
            className="draft-confirm"
            title={title()}
            confirmLabel={
              all
                ? t('draftReview.publishAll', {
                    count: change.originals.length,
                  })
                : t(
                    discard
                      ? 'management.discard'
                      : remove
                        ? 'review.delete'
                        : 'draftReview.publish',
                  )
            }
            danger={remove || discard}
            blocked={model.review.saving || (!discard && !model.canChange)}
            onCancel={model.cancel}
            onConfirm={() => void model.confirm()}
          >
            <p class="mb-2 font-medium">{model.destination}</p>
            {commands.length > 0 && (
              <p
                class="gh-error mb-2 rounded-md border border-current p-2"
                role="alert"
                data-draft-commands
              >
                {t('draftReview.commands')}
                <code class="mt-1 block font-semibold">
                  {commands.join(' · ')}
                </code>
              </p>
            )}
            {!discard && !all && (
              <p class="gh-hint mb-2">{model.describe(change.original)}</p>
            )}
            {!!text.trim() && (
              <p class="mb-2 whitespace-pre-wrap rounded-md bg-canvas-muted p-2">
                {text}
              </p>
            )}
            {discard && t('management.discardHint')}
            {!discard && !remove && t('draftReview.audience')}
          </ConfirmDialog>
        );
      }}
    </Show>
  );
}
