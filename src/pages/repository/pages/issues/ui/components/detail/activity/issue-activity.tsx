import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { addIssueComment } from '@/shared/api/gitlab/endpoints/issues/activity';
import { t } from '@/shared/lib/i18n';
import { IssueActivityVM } from '../../../../model/detail/activity/issue-activity';
import { IssueError } from '../../issue-error';
import { IssueCommentForm } from './issue-comment-form';
import { IssueDiscussion } from './issue-discussion';
export const IssueActivity = withPropsViewModel(IssueActivityVM, (props) => {
  const model = props.model;
  const threads = createMemo(() =>
    model.discussions.data
      ?.filter((thread) =>
        thread.notes.some((note) => model.showSystem || !note.system),
      )
      .sort(
        (a, b) =>
          Date.parse(a.notes[0].created_at) - Date.parse(b.notes[0].created_at),
      ),
  );
  const reload = () => {
    model.discussions.reload();
    props.reloadIssue();
  };
  return (
    <section class="glass-panel issue-card space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="font-semibold">{t('issues.activity')}</h2>
        <label class="flex items-center gap-2 text-fg-muted text-sm">
          <input
            type="checkbox"
            checked={model.showSystem}
            onChange={(event) => model.setShowSystem(event.target.checked)}
          />
          {t('issues.showSystem')}
        </label>
      </div>
      {model.discussions.loading && !threads() && (
        <p role="status" class="text-fg-muted text-sm">
          {t('common.loading')}
        </p>
      )}
      <IssueError
        error={model.discussions.error}
        retry={model.discussions.reload}
      />
      {threads()?.length === 0 && (
        <p class="text-fg-muted text-sm">{t('issues.noActivity')}</p>
      )}
      <div class="space-y-3">
        {threads()?.map((thread) => (
          <For each={[thread.id]}>
            {() => (
              <IssueDiscussion
                scope={props.scope}
                target={props.target}
                thread={thread}
                projectPath={props.projectPath}
                viewerId={props.viewerId}
                showSystem={model.showSystem}
                reload={reload}
              />
            )}
          </For>
        ))}
      </div>
      <IssueCommentForm
        scope={props.scope}
        label={t('issues.comment')}
        draft={model.discussionState}
        allowThread
        save={(body, thread) =>
          addIssueComment(
            props.scope.connection,
            props.target,
            body,
            undefined,
            thread,
          )
        }
        onSaved={reload}
      />
    </section>
  );
});
