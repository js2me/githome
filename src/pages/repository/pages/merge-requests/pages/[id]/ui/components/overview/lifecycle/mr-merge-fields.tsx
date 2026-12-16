import { Lock } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import type { GitLabMergeOptions } from '@/shared/api/gitlab/endpoints/merge-requests/lifecycle/merge-options';
import { t } from '@/shared/lib/i18n';
import type { MrMerge } from '../../../../model/merge/mr-merge';
import { MrMergeMessage } from './mr-merge-message';

export const MrMergeFields = observer(
  ({ model, options }: { model: MrMerge; options: GitLabMergeOptions }) => {
    const id = useId();
    const removeId = `${id}-remove`;
    const squashId = `${id}-squash`;

    return (
      <>
        <fieldset className="mr-merge-settings" disabled={model.busy}>
          <legend>{t('review.mergeSettings')}</legend>
          <div className="mr-merge-settings__rows">
            {model.canApprove && (
              <label className="mr-merge-settings__row">
                <input
                  type="checkbox"
                  checked={model.approve}
                  onChange={(event) => {
                    model.approve = event.target.checked;
                  }}
                />
                <span className="mr-merge-settings__name">
                  {t('review.mergeApprove')}
                </span>
              </label>
            )}
            {model.pipeline && (
              <label className="mr-merge-settings__row">
                <input
                  type="checkbox"
                  checked={model.cancelPipeline}
                  aria-labelledby={`${id}-pipeline`}
                  aria-describedby={`${id}-pipeline-help`}
                  onChange={(event) => {
                    model.cancelPipeline = event.target.checked;
                  }}
                />
                <span>
                  <span
                    id={`${id}-pipeline`}
                    className="mr-merge-settings__name"
                  >
                    {t('review.mergeCancelPipeline', { id: model.pipeline.id })}
                  </span>
                  <span
                    id={`${id}-pipeline-help`}
                    className="mr-merge-settings__help"
                  >
                    {t('review.mergeCancelPipelineHelp')}
                  </span>
                </span>
              </label>
            )}
            {options.userPermissions.removeSourceBranch && (
              <label className="mr-merge-settings__row">
                <input
                  type="checkbox"
                  checked={model.removeSourceBranch}
                  aria-labelledby={removeId}
                  aria-describedby={`${removeId}-help`}
                  onChange={(event) => {
                    model.removeSourceBranch = event.target.checked;
                  }}
                />
                <span>
                  <span id={removeId} className="mr-merge-settings__name">
                    {t('review.deleteSourceBranch')}
                  </span>
                  <span
                    id={`${removeId}-help`}
                    className="mr-merge-settings__help"
                  >
                    {t('review.mergeRemoveBranchHelp')}
                  </span>
                </span>
              </label>
            )}
            {options.squashReadOnly ? (
              <div className="mr-merge-settings__row">
                <Lock className="mr-merge-settings__lock size-4" aria-hidden />
                <div>
                  <div className="mr-merge-settings__name">
                    {t('review.squashCommits')}
                    <span
                      className="mr-merge-settings__badge"
                      data-enabled={options.squashOnMerge}
                    >
                      {t(
                        options.squashOnMerge
                          ? 'review.mergeSquashOn'
                          : 'review.mergeSquashOff',
                      )}
                    </span>
                  </div>
                  <p className="mr-merge-settings__help">
                    {t('review.mergeSquashLocked')}
                  </p>
                </div>
              </div>
            ) : (
              <label className="mr-merge-settings__row">
                <input
                  type="checkbox"
                  checked={model.squash}
                  aria-labelledby={squashId}
                  aria-describedby={`${squashId}-help`}
                  onChange={(event) => {
                    model.squash = event.target.checked;
                  }}
                />
                <span>
                  <span id={squashId} className="mr-merge-settings__name">
                    {t('review.squashCommits')}
                  </span>
                  <span
                    id={`${squashId}-help`}
                    className="mr-merge-settings__help"
                  >
                    {t(
                      options.commitCount === 1
                        ? 'review.mergeSquashSingle'
                        : 'review.mergeSquashHelp',
                    )}
                  </span>
                </span>
              </label>
            )}
          </div>
        </fieldset>
        {options.mergeRequestsFfOnlyEnabled ? (
          <p className="text-fg-muted text-sm">
            {t('review.mergeFastForward')}
          </p>
        ) : (
          <MrMergeMessage
            label={t('review.mergeCommitMessage')}
            value={model.commitMessage}
            defaultValue={options.defaultMergeCommitMessage ?? ''}
            disabled={model.busy}
            onChange={(value) => {
              model.commitMessage = value;
            }}
          />
        )}
        {model.canEditSquashMessage && (
          <MrMergeMessage
            label={t('review.squashCommitMessage')}
            value={model.squashMessage}
            defaultValue={options.defaultSquashCommitMessage ?? ''}
            disabled={model.busy}
            onChange={(value) => {
              model.squashMessage = value;
            }}
          />
        )}
      </>
    );
  },
);
