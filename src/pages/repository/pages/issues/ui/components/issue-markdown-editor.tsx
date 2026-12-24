import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { IssueMarkdownEditorVM } from '../../model/form/issue-markdown-editor';
export const IssueMarkdownEditor = withPropsViewModel(
  IssueMarkdownEditorVM,
  (_props) => {
    const model = _props.model;
    const project = derived(
      () => _props.scope.workspace.stores.repository.project,
    );
    const projectPath = derived(() =>
      project.value?.id === _props.scope.projectId
        ? project.value.path_with_namespace
        : undefined,
    );
    return (
      <div class="min-w-0 space-y-2">
        <div class="flex items-center justify-between gap-2 text-sm">
          <label for={model.preview ? undefined : _props.id}>
            {_props.label}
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
              connection={_props.scope.connection}
              projectId={_props.scope.projectId}
              projectPath={projectPath.value ?? ''}
              text={_props.value}
            />
          </div>
        ) : (
          <GitlabCommentEditor
            id={_props.id}
            aria-label={_props.label}
            projectId={_props.scope.projectId}
            value={_props.value}
            onChange={_props.onChange}
            disabled={_props.pending}
            rows={4}
          />
        )}
      </div>
    );
  },
);
