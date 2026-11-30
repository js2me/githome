import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/gitlab-markdown';
import { IssueMarkdownEditorVM } from '../model/form/issue-markdown-editor';

export const IssueMarkdownEditor = withPropsViewModel(
  IssueMarkdownEditorVM,
  ({ model, scope, value, onChange, label, pending, id }) => {
    const { preview, setPreview } = model;
    const project = scope.workspace.stores.repository.project;
    const projectPath =
      project?.id === scope.projectId ? project.path_with_namespace : undefined;
    return (
      <div className="min-w-0 space-y-2">
        <div className="flex items-center justify-between gap-2 text-sm">
          <label htmlFor={preview ? undefined : id}>{label}</label>
          <button
            type="button"
            className="glass-control issue-button"
            aria-pressed={preview}
            onClick={() => setPreview(!preview)}
          >
            {t(preview ? 'issues.write' : 'issues.preview')}
          </button>
        </div>
        {preview ? (
          <div className="glass-input min-h-22 rounded-xl p-3">
            <GitLabMarkdown
              connection={scope.connection}
              projectId={scope.projectId}
              projectPath={projectPath ?? ''}
              text={value}
            />
          </div>
        ) : (
          <GitlabCommentEditor
            id={id}
            aria-label={label}
            projectId={scope.projectId}
            value={value}
            onChange={onChange}
            disabled={pending}
            rows={4}
          />
        )}
      </div>
    );
  },
);
