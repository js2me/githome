import { createUniqueId } from 'solid-js';
import type { GitLabMergeOptions } from '@/shared/api/gitlab/endpoints/merge-requests/lifecycle/merge-options';
import { t } from '@/shared/lib/i18n';
import { Lock } from '@/shared/lib/solid/icons';
import type { MrMerge } from '../../../../model/merge/mr-merge';
import { MrMergeMessage } from './mr-merge-message';
export const MrMergeFields = (_props: {
  model: MrMerge;
  options: GitLabMergeOptions;
}) => {
  const model = _props.model;
  const id = createUniqueId();
  const removeId = `${id}-remove`;
  const squashId = `${id}-squash`;
  return (
    <>
      <fieldset class="mr-merge-settings" disabled={model.busy}>
        <legend>{t('review.mergeSettings')}</legend>
        <div class="mr-merge-settings__rows">
          {model.canApprove && (
            <label class="mr-merge-settings__row">
              <input
                type="checkbox"
                checked={model.approve}
                onChange={(event) => {
                  model.approve = event.target.checked;
                }}
              />
              <span class="mr-merge-settings__name">
                {t('review.mergeApprove')}
              </span>
            </label>
          )}
          {model.pipeline && (
            <label class="mr-merge-settings__row">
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
                <span id={`${id}-pipeline`} class="mr-merge-settings__name">
                  {t('review.mergeCancelPipeline', {
                    id: model.pipeline.id,
                  })}
                </span>
                <span
                  id={`${id}-pipeline-help`}
                  class="mr-merge-settings__help"
                >
                  {t('review.mergeCancelPipelineHelp')}
                </span>
              </span>
            </label>
          )}
          {_props.options.userPermissions.removeSourceBranch && (
            <label class="mr-merge-settings__row">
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
                <span id={removeId} class="mr-merge-settings__name">
                  {t('review.deleteSourceBranch')}
                </span>
                <span id={`${removeId}-help`} class="mr-merge-settings__help">
                  {t('review.mergeRemoveBranchHelp')}
                </span>
              </span>
            </label>
          )}
          {_props.options.squashReadOnly ? (
            <div class="mr-merge-settings__row">
              <Lock
                className="mr-merge-settings__lock size-4"
                aria-hidden="true"
              />
              <div>
                <div class="mr-merge-settings__name">
                  {t('review.squashCommits')}
                  <span
                    class="mr-merge-settings__badge"
                    data-enabled={_props.options.squashOnMerge}
                  >
                    {t(
                      _props.options.squashOnMerge
                        ? 'review.mergeSquashOn'
                        : 'review.mergeSquashOff',
                    )}
                  </span>
                </div>
                <p class="mr-merge-settings__help">
                  {t('review.mergeSquashLocked')}
                </p>
              </div>
            </div>
          ) : (
            <label class="mr-merge-settings__row">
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
                <span id={squashId} class="mr-merge-settings__name">
                  {t('review.squashCommits')}
                </span>
                <span id={`${squashId}-help`} class="mr-merge-settings__help">
                  {t(
                    _props.options.commitCount === 1
                      ? 'review.mergeSquashSingle'
                      : 'review.mergeSquashHelp',
                  )}
                </span>
              </span>
            </label>
          )}
        </div>
      </fieldset>
      {_props.options.mergeRequestsFfOnlyEnabled ? (
        <p class="text-fg-muted text-sm">{t('review.mergeFastForward')}</p>
      ) : (
        <MrMergeMessage
          label={t('review.mergeCommitMessage')}
          value={model.commitMessage}
          defaultValue={_props.options.defaultMergeCommitMessage ?? ''}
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
          defaultValue={_props.options.defaultSquashCommitMessage ?? ''}
          disabled={model.busy}
          onChange={(value) => {
            model.squashMessage = value;
          }}
        />
      )}
    </>
  );
};
