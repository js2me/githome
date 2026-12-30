import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { reviewCommands } from '../../../model/draft-review/commands';
import { DraftDialogVM } from '../../../model/draft-review/dialog';
import { ReviewDecisionPreview } from './decision';
import { ReviewPreview } from './preview';

export function ReviewConfirmation() {
  const model = useViewModel(DraftDialogVM);
  return (
    <Show when={model.prompt} keyed>
      {(change) => {
        const discard = change.type === 'discard';
        const remove = change.type === 'delete';
        const all = change.type === 'publishAll';
        const text =
          discard || change.type === 'publish'
            ? ''
            : all
              ? change.summary
              : change.original.note;
        const commands = reviewCommands(change);
        const title = () =>
          t(
            discard
              ? 'management.discardTitle'
              : remove
                ? 'draftReview.delete'
                : all
                  ? model.completionOnly
                    ? 'draftReview.confirmReviewed'
                    : 'draftReview.confirmAll'
                  : 'draftReview.confirmOne',
          );
        return (
          <ConfirmDialog
            className="draft-confirm"
            title={title()}
            confirmLabel={
              all
                ? model.publishLabel
                : t(
                    discard
                      ? 'management.discard'
                      : remove
                        ? 'review.delete'
                        : 'draftReview.publish',
                  )
            }
            danger={remove || discard}
            blocked={
              model.review.saving ||
              (!discard && !model.canChange) ||
              (all && !model.canPublishAll)
            }
            onCancel={model.cancel}
            onConfirm={() => void model.confirm()}
          >
            <p class="mb-2 font-medium">{model.destination}</p>
            {!discard && !remove && !model.completionOnly && (
              <p class="gh-hint mb-2">{t('draftReview.audience')}</p>
            )}
            {all && !!change.retained?.length && (
              <p class="mb-3 font-medium" data-draft-retained>
                {t('draftReview.retained', { count: change.retained.length })}
              </p>
            )}
            {all && <ReviewDecisionPreview />}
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
            {remove && (
              <p class="gh-hint mb-2">{model.describe(change.original)}</p>
            )}
            {change.type === 'publish' && (
              <ReviewPreview notes={[change.original]} />
            )}
            {all && !!change.originals.length && (
              <ReviewPreview notes={change.originals} />
            )}
            {!!text.trim() && (
              <p class="mb-2 whitespace-pre-wrap rounded-md bg-canvas-muted p-2">
                {text}
              </p>
            )}
            {discard && t('management.discardHint')}
          </ConfirmDialog>
        );
      }}
    </Show>
  );
}
