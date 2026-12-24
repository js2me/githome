import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import type { IssueType } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { IssueFormVM } from '../../../model/form/issue-form';
import { IssueMarkdownEditor } from '../issue-markdown-editor';
import { IssueMetadataFields } from './issue-metadata-fields';
export const IssueForm = withPropsViewModel(IssueFormVM, (_props) => {
  const model = _props.model;
  const id = createUniqueId();
  const types: IssueType[] = ['issue', 'incident', 'test_case'];
  return (
    <>
      {(() => {
        if (!_props.issue || model.type === 'task') types.push('task');
        return (
          <form
            class="glass-panel issue-card space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!model.title.trim()) return;
              const patch = {
                ...model.fields,
                title: model.title.trim(),
              };
              if (model.description !== (_props.issue?.description ?? ''))
                patch.description = model.description;
              if (model.confidential !== (_props.issue?.confidential ?? false))
                patch.confidential = model.confidential;
              if (model.type !== (_props.issue?.issue_type ?? 'issue'))
                patch.issue_type = model.type;
              if (model.dueDate !== (_props.issue?.due_date ?? ''))
                patch.due_date = model.dueDate;
              if (model.weight !== (_props.issue?.weight?.toString() ?? ''))
                patch.weight =
                  model.weight === '' ? null : Number(model.weight);
              void model.action.run(() => _props.onSave(patch), _props.onSaved);
            }}
          >
            <fieldset disabled={model.action.pending} class="min-w-0 space-y-4">
              <label class="issue-field">
                {t('issues.issueTitle')}
                <input
                  class="glass-input issue-input"
                  value={model.title}
                  required
                  onInput={(event) => model.setTitle(event.target.value)}
                />
              </label>
              <IssueMarkdownEditor
                scope={_props.scope}
                id={id}
                value={model.description}
                onChange={model.setDescription}
                label={t('review.description')}
                pending={model.action.pending}
              />
              <IssueMetadataFields
                scope={_props.scope}
                issue={_props.issue}
                onChange={model.patchMetadata}
              />
              <div class="grid gap-3 sm:grid-cols-3">
                <label class="issue-field">
                  {t('issues.type')}
                  <select
                    class="glass-input issue-input"
                    value={model.type}
                    onChange={(event) =>
                      model.setType(event.target.value as IssueType)
                    }
                  >
                    {types.map((value) => (
                      <option value={value}>{t(`issues.type.${value}`)}</option>
                    ))}
                  </select>
                </label>
                <label class="issue-field">
                  {t('issues.dueDate')}
                  <input
                    type="date"
                    class="glass-input issue-input"
                    value={model.dueDate}
                    onInput={(event) => model.setDueDate(event.target.value)}
                  />
                </label>
                {_props.issue?.weight !== undefined && (
                  <label class="issue-field">
                    {t('issues.weight')}
                    <input
                      type="number"
                      min="0"
                      class="glass-input issue-input"
                      value={model.weight}
                      onInput={(event) => model.setWeight(event.target.value)}
                    />
                  </label>
                )}
              </div>
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={model.confidential}
                  onChange={(event) =>
                    model.setConfidential(event.target.checked)
                  }
                />
                {t('issues.confidential')}
              </label>
            </fieldset>
            {model.action.error != null && (
              <StatusMessage error>
                {String(
                  model.action.error instanceof Error
                    ? model.action.error.message
                    : model.action.error,
                )}
              </StatusMessage>
            )}
            <div class="flex flex-wrap gap-2">
              <button
                class="glass-primary issue-primary"
                type="submit"
                disabled={model.action.pending || !model.title.trim()}
              >
                {t(
                  model.action.pending
                    ? 'common.saving'
                    : _props.issue
                      ? 'common.save'
                      : 'issues.create',
                )}
              </button>
              <button
                class="glass-control issue-button"
                type="button"
                disabled={model.action.pending}
                onClick={_props.onCancel}
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        );
      })()}
    </>
  );
});
