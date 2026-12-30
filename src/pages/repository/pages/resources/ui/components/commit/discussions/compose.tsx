import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import { CircleCheck } from '@/shared/lib/solid/icons';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { ProjectResourcePageVM } from '../../../../model/vm';

export function CommitCompose() {
  const page = useViewModel(ProjectResourcePageVM);
  const notes = page.commitDiscussions;
  const posting = () =>
    notes.pending?.kind === 'comment' || notes.pending?.kind === 'thread';
  return (
    <form
      class="commit-compose"
      onSubmit={(event) => {
        event.preventDefault();
        void notes.submit();
      }}
    >
      <GitlabCommentEditor
        projectId={page.projectId}
        bindUploadsToProject
        rows={3}
        aria-label={t('diff.addAComment')}
        placeholder={t('diff.writeAComment')}
        value={notes.drafts.generalDraft}
        onChange={notes.setComment}
        onUploadPending={notes.setUploading}
        onSubmitShortcut={() => void notes.submit()}
        disabled={posting()}
      />
      <Show when={!isOnline() || notes.generalError}>
        <p role="alert" class="gh-error">
          {isOnline() ? notes.generalError : t('connection.offline')}
        </p>
      </Show>
      <footer>
        <label>
          <input
            type="checkbox"
            checked={notes.drafts.threaded}
            disabled={posting()}
            onChange={(event) => notes.setThreaded(event.currentTarget.checked)}
          />
          {t('issues.startThread')}
        </label>
        <Show when={notes.drafts.posted}>
          <span
            role="status"
            class="inline-flex items-center gap-1 text-success-fg"
          >
            <CircleCheck aria-hidden="true" className="size-4" />
            {t('commits.posted')}
          </span>
        </Show>
        <button
          type="submit"
          class="gh-btn gh-btn-primary gh-btn-sm"
          disabled={!notes.canPost}
          aria-keyshortcuts="Control+Enter"
        >
          {posting() ? t('review.posting') : t('diff.post')}
        </button>
      </footer>
    </form>
  );
}
