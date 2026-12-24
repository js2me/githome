import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { IssueMarkdownEditorVM } from '../../model/form/issue-markdown-editor';
export const IssueMarkdownEditor = withPropsViewModel(
  IssueMarkdownEditorVM,
  (props) => {
    const model = props.model;

    const projectPath = () =>
      props.scope.workspace.stores.repository.project?.id ===
      props.scope.projectId
        ? props.scope.workspace.stores.repository.project.path_with_namespace
        : undefined;
    return (
      <div class="min-w-0 space-y-2">
        <div class="flex items-center justify-between gap-2 text-sm">
          <label for={model.preview ? undefined : props.id}>
            {props.label}
          </label>
          <button
            type="button"
            class="glass-control issue-button"
            aria-pressed={model.preview}
            onClick={() => model.setPreview(!model.preview)}
          >
            {t(model.preview ? 'issues.write' : 'issues.preview')}
          </button>
        </div>
        {model.preview ? (
          <div class="glass-input min-h-22 rounded-xl p-3">
            <GitLabMarkdown
              connection={props.scope.connection}
              projectId={props.scope.projectId}
              projectPath={projectPath() ?? ''}
              text={props.value}
            />
          </div>
        ) : (
          <GitlabCommentEditor
            id={props.id}
            aria-label={props.label}
            projectId={props.scope.projectId}
            value={props.value}
            onChange={props.onChange}
            disabled={props.pending}
            rows={4}
          />
        )}
      </div>
    );
  },
);
