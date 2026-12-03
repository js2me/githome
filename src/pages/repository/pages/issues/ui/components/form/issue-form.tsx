import { withPropsViewModel } from 'mobx-view-model-react';
import { useId } from 'react';
import type { IssueType } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { IssueFormVM } from '../../../model/form/issue-form';
import { IssueMarkdownEditor } from '../issue-markdown-editor';
import { IssueMetadataFields } from './issue-metadata-fields';

export const IssueForm = withPropsViewModel(
  IssueFormVM,
  ({ model, scope, issue, onSave, onSaved, onCancel }) => {
    const {
      title,
      description,
      confidential,
      type,
      dueDate,
      weight,
      fields,
      action,
      setTitle,
      setDescription,
      setConfidential,
      setType,
      setDueDate,
      setWeight,
      patchMetadata,
    } = model;
    const id = useId();
    const types: IssueType[] = ['issue', 'incident', 'test_case'];
    if (!issue || type === 'task') types.push('task');

    return (
      <form
        className="glass-panel issue-card space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return;
          const patch = { ...fields, title: title.trim() };
          if (description !== (issue?.description ?? ''))
            patch.description = description;
          if (confidential !== (issue?.confidential ?? false))
            patch.confidential = confidential;
          if (type !== (issue?.issue_type ?? 'issue')) patch.issue_type = type;
          if (dueDate !== (issue?.due_date ?? '')) patch.due_date = dueDate;
          if (weight !== (issue?.weight?.toString() ?? ''))
            patch.weight = weight === '' ? null : Number(weight);
          void action.run(() => onSave(patch), onSaved);
        }}
      >
        <fieldset disabled={action.pending} className="min-w-0 space-y-4">
          <label className="issue-field">
            {t('issues.issueTitle')}
            <input
              className="glass-input issue-input"
              value={title}
              required
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <IssueMarkdownEditor
            scope={scope}
            id={id}
            value={description}
            onChange={setDescription}
            label={t('review.description')}
            pending={action.pending}
          />
          <IssueMetadataFields
            scope={scope}
            issue={issue}
            onChange={patchMetadata}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="issue-field">
              {t('issues.type')}
              <select
                className="glass-input issue-input"
                value={type}
                onChange={(event) => setType(event.target.value as IssueType)}
              >
                {types.map((value) => (
                  <option key={value} value={value}>
                    {t(`issues.type.${value}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="issue-field">
              {t('issues.dueDate')}
              <input
                type="date"
                className="glass-input issue-input"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </label>
            {issue?.weight !== undefined && (
              <label className="issue-field">
                {t('issues.weight')}
                <input
                  type="number"
                  min="0"
                  className="glass-input issue-input"
                  value={weight}
                  onChange={(event) => setWeight(event.target.value)}
                />
              </label>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={confidential}
              onChange={(event) => setConfidential(event.target.checked)}
            />
            {t('issues.confidential')}
          </label>
        </fieldset>
        {action.error != null && (
          <StatusMessage error>
            {String(
              action.error instanceof Error
                ? action.error.message
                : action.error,
            )}
          </StatusMessage>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            className="glass-primary issue-primary"
            type="submit"
            disabled={action.pending || !title.trim()}
          >
            {t(
              action.pending
                ? 'common.saving'
                : issue
                  ? 'common.save'
                  : 'issues.create',
            )}
          </button>
          <button
            className="glass-control issue-button"
            type="button"
            disabled={action.pending}
            onClick={onCancel}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    );
  },
);
