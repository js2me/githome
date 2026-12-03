import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import type { GitLabMergeOptions } from '@/shared/api/gitlab/endpoints/merge-requests/lifecycle/merge-options';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { MrMerge } from '../../../../model/merge/mr-merge';

export const MrMergeFields = observer(
  ({
    model,
    options,
    onShowCommits,
  }: {
    model: MrMerge;
    options: GitLabMergeOptions;
    onShowCommits: () => void;
  }) => {
    const commitCountId = useId();
    if (options.autoMergeEnabled)
      return <StatusMessage>{t('review.autoMergeEnabled')}</StatusMessage>;
    if (options.mergeOngoing)
      return <StatusMessage>{t('review.merging')}</StatusMessage>;
    if (!model.mode)
      return model.failedChecks.length &&
        options.userPermissions.canMerge ? null : (
        <StatusMessage>
          {t(
            options.userPermissions.canMerge
              ? 'review.mergeChecksNotPassed'
              : 'review.mergePermissionRequired',
          )}
        </StatusMessage>
      );

    const pipelineStatus = options.headPipeline?.status.toLowerCase();
    return (
      <>
        {model.mode !== 'immediate' && (
          <StatusMessage>{t('review.mergeAfterGitLabChecks')}</StatusMessage>
        )}
        {model.mode === 'immediate' &&
          (pipelineStatus === 'failed' || pipelineStatus === 'canceled') && (
            <StatusMessage>
              {t('review.mergeFailedPipelineWarning')}
            </StatusMessage>
          )}
        <fieldset className="grid min-w-0 gap-3 text-sm" disabled={model.busy}>
          {options.userPermissions.removeSourceBranch && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={model.removeSourceBranch}
                onChange={(event) => {
                  model.removeSourceBranch = event.target.checked;
                }}
              />
              {t('review.deleteSourceBranch')}
            </label>
          )}
          {(!options.squashReadOnly || options.squashOnMerge) && (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={model.squash}
                  disabled={options.squashReadOnly}
                  aria-describedby={commitCountId}
                  onChange={(event) => {
                    model.squash = event.target.checked;
                  }}
                />
                {t('review.squashCommits')}
              </label>
              <span className="text-fg-muted" aria-hidden>
                ·
              </span>
              <button
                id={commitCountId}
                type="button"
                className="cursor-pointer text-fg-link underline decoration-current/45 underline-offset-2 hover:decoration-current disabled:cursor-default disabled:opacity-50"
                onClick={onShowCommits}
              >
                {options.commitCount == null
                  ? t('workbench.commits')
                  : t('review.mergeCommitCount', {
                      count: options.commitCount,
                    })}
              </button>
            </div>
          )}
          {!options.mergeRequestsFfOnlyEnabled && (
            <label className="grid gap-1 font-semibold">
              {t('review.mergeCommitMessage')}
              <textarea
                className="glass-input min-h-16 rounded-xl p-2 font-normal"
                value={model.commitMessage}
                onChange={(event) => {
                  model.commitMessage = event.target.value;
                }}
              />
            </label>
          )}
          {model.canEditSquashMessage && (
            <label className="grid gap-1 font-semibold">
              {t('review.squashCommitMessage')}
              <textarea
                className="glass-input min-h-16 rounded-xl p-2 font-normal"
                value={model.squashMessage}
                onChange={(event) => {
                  model.squashMessage = event.target.value;
                }}
              />
            </label>
          )}
        </fieldset>
      </>
    );
  },
);
