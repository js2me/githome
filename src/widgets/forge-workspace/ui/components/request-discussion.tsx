import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { readReviewNote } from '@/shared/lib/reviewed-files/note';
import { Markdown } from '@/shared/ui/markdown/ui';
import { ForgeWorkspaceVM } from '../../model/vm';
import { ForgeLoadMore } from './load-more';
import { ForgeQueryStatus } from './query-status';
export const ForgeRequestDiscussion = () => {
  const model = useViewModel(ForgeWorkspaceVM);

  return (
    <div class="grid min-w-0 gap-3">
      <h2 class="font-semibold text-lg">{t('review.comments')}</h2>
      <ForgeQueryStatus query={model.comments} />
      {model.visibleComments?.length === 0 && !model.comments.hasNextPage && (
        <p>{t('forge.noComments')}</p>
      )}
      <ul class="grid gap-2">
        {model.visibleComments?.map((comment) => (
          <li class="glass-control rounded-lg p-3">
            <p class="font-semibold text-sm">{comment.author?.name}</p>
            <Markdown
              text={readReviewNote(comment.body)?.message ?? comment.body}
            />
          </li>
        ))}
      </ul>
      <ForgeLoadMore query={model.comments} />
      <form
        class="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void model.submitComment();
        }}
      >
        <label class="grid gap-2">
          {t('review.enterAComment')}
          <textarea
            class="glass-input w-full rounded-lg p-3"
            disabled={model.createComment.isPending}
            rows={3}
            value={model.draft}
            onInput={(event) => model.setDraft(event.target.value)}
          />
        </label>
        {model.createComment.error && (
          <p role="alert">{model.createComment.error.message}</p>
        )}
        <button
          class="glass-primary w-fit rounded-lg px-3 py-2"
          type="submit"
          disabled={model.createComment.isPending || !model.draft.trim()}
        >
          {t('forge.postComment')}
        </button>
      </form>
    </div>
  );
};
