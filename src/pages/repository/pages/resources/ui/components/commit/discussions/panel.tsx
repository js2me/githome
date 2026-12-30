import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { buildInlineThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { t } from '@/shared/lib/i18n';
import { FileCode } from '@/shared/lib/solid/icons';
import { DiffThreadRow } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/diff-thread-row';
import { Link } from '@/shared/ui/route-link/ui';
import { ProjectResourcePageVM } from '../../../../model/vm';
import { CommitCompose } from './compose';

export function CommitDiscussionPanel() {
  const { commitDiscussions: notes, commitInfo: info } = useViewModel(
    ProjectResourcePageVM,
  );
  return (
    <section class="commit-comments" aria-label={t('review.comments')}>
      <Show when={notes.canWrite}>
        <CommitCompose />
      </Show>
      <Show when={notes.query.isLoading}>
        <p role="status" class="gh-hint">
          {t('common.loading')}
        </p>
      </Show>
      <Show when={notes.query.error}>
        <p class="gh-error flex flex-wrap items-center gap-2" role="alert">
          {t('commits.notesFailed')}
          <button
            type="button"
            class="gh-btn gh-btn-sm"
            disabled={notes.query.isFetching}
            onClick={() => void notes.query.refetch()}
          >
            {t('common.retry')}
          </button>
        </p>
      </Show>
      <Show
        when={notes.query.data && !notes.all.length && !notes.query.hasNextPage}
      >
        <p class="gh-hint">{t('review.noCommentsYet')}</p>
      </Show>
      <For each={notes.all}>
        {(discussion) => {
          const position = discussion.notes.find(
            (note) => note.position,
          )?.position;
          const old = position?.old_line != null && position?.new_line == null;
          const path = old
            ? position?.old_path
            : (position?.new_path ?? position?.old_path);
          const line = old ? position?.old_line : position?.new_line;
          return (
            <Show when={buildInlineThread(discussion)} keyed>
              {(thread) => (
                <div data-commit-thread={discussion.id} class="commit-thread">
                  <Show when={path}>
                    <Link
                      className="commit-thread-file"
                      href={info.fileHref(path ?? undefined, old)}
                    >
                      <FileCode
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {path}
                        {line && `:${line}`}
                      </span>
                    </Link>
                  </Show>
                  <DiffThreadRow
                    {...notes.threadActions}
                    placement="conversation"
                    expanded
                    thread={thread}
                    noteEdits={notes.drafts.edits}
                    replyDraft={notes.drafts.reply(discussion.id)}
                    onReplyThread={
                      !notes.canWrite || discussion.individual_note
                        ? undefined
                        : notes.reply
                    }
                    onUpdateNote={notes.canWrite ? notes.update : undefined}
                    onDeleteNote={notes.canWrite ? notes.remove : undefined}
                  />
                </div>
              )}
            </Show>
          );
        }}
      </For>
      <Show when={notes.query.hasNextPage}>
        <button
          type="button"
          class="gh-btn justify-self-center"
          data-more-comments
          disabled={!!notes.pending || notes.query.isFetching}
          onClick={() => void notes.query.fetchNextPage()}
        >
          {t('environments.loadMore')}
        </button>
      </Show>
    </section>
  );
}
