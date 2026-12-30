import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowRotateRight, Comment, FileCode } from '@/shared/lib/solid/icons';
import { ProjectResourcePageVM } from '../../../../model/vm';
import './discussions.css';

export function CommitNavigation() {
  const { commitDiscussions: notes, diff } = useViewModel(
    ProjectResourcePageVM,
  );
  const count = () =>
    diff.data?.pages.reduce((sum, page) => sum + page.items.length, 0) ?? 0;
  return (
    <div class="commit-navigation">
      <button
        type="button"
        data-commit-view="changes"
        aria-pressed={!notes.drafts.commentsOpen}
        onClick={() => notes.viewComments(false)}
      >
        <FileCode aria-hidden="true" />
        {t('review.changes')}
        <Show when={diff.data}>
          <span>
            {count()}
            {diff.hasNextPage && '+'}
          </span>
        </Show>
      </button>
      <button
        type="button"
        data-commit-view="comments"
        aria-pressed={notes.drafts.commentsOpen}
        onClick={() => notes.viewComments(true)}
      >
        <Comment aria-hidden="true" />
        {t('review.comments')}
        <Show when={notes.query.data}>
          <span>
            {notes.count}
            {notes.query.hasNextPage && '+'}
          </span>
        </Show>
        <Show when={notes.query.error}>
          <strong class="text-danger-fg" title={t('commits.notesFailed')}>
            !
          </strong>
        </Show>
      </button>
      <Show when={notes.drafts.commentsOpen}>
        <button
          type="button"
          class="gh-btn gh-btn-quiet gh-btn-sm gh-btn-icon ms-auto"
          title={t('commits.refreshNotes')}
          aria-label={t('commits.refreshNotes')}
          disabled={!!notes.pending || notes.query.isFetching}
          onClick={() => void notes.query.refetch()}
        >
          <ArrowRotateRight
            className={notes.query.isFetching ? 'animate-spin' : ''}
            aria-hidden="true"
          />
        </button>
      </Show>
    </div>
  );
}
