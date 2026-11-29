import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import {
  REVIEWED_FILES_EMOJI,
  readReviewedFiles,
} from '@/shared/lib/reviewed-files/note';
import { Markdown } from '@/shared/ui/markdown';
import type { ForgeWorkspaceVM } from '../model/workspace';
import { ForgeLoadMore } from './load-more';
import { ForgeQueryStatus } from './query-status';

export const ForgeRequestDiscussion = observer(
  ({ model }: { model: ForgeWorkspaceVM }) => {
    const comments = model.visibleComments;
    const mutation = model.createComment;
    return (
      <div className="grid min-w-0 gap-3">
        <h2 className="font-semibold text-lg">{t('review.comments')}</h2>
        <ForgeQueryStatus query={model.comments} />
        {comments?.length === 0 && !model.comments.hasNextPage && (
          <p>{t('forge.noComments')}</p>
        )}
        <ul className="grid gap-2">
          {comments?.map((comment) => (
            <li className="glass-control rounded-lg p-3" key={comment.id}>
              <p className="font-semibold text-sm">{comment.author?.name}</p>
              <Markdown
                text={
                  readReviewedFiles(comment.body)
                    ? REVIEWED_FILES_EMOJI
                    : comment.body
                }
              />
            </li>
          ))}
        </ul>
        <ForgeLoadMore query={model.comments} />
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void model.submitComment();
          }}
        >
          <label className="grid gap-2">
            {t('review.enterAComment')}
            <textarea
              className="glass-input w-full rounded-lg p-3"
              disabled={mutation.isPending}
              rows={3}
              value={model.draft}
              onChange={(event) => model.setDraft(event.target.value)}
            />
          </label>
          {mutation.error && <p role="alert">{mutation.error.message}</p>}
          <button
            className="glass-primary w-fit rounded-lg px-3 py-2"
            type="submit"
            disabled={mutation.isPending || !model.draft.trim()}
          >
            {t('forge.postComment')}
          </button>
        </form>
      </div>
    );
  },
);
