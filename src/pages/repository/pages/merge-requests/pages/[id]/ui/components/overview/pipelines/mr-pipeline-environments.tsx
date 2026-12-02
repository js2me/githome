import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { MergeRequestEnvironments } from '../../../../model/pipelines/merge-request-environments';
import { MrEnvironmentHistoryPopover } from './mr-environment-history-popover';
import { MrPipelineEnvironment } from './mr-pipeline-environment';

export const MrPipelineEnvironments = observer(
  ({ model }: { model: MergeRequestEnvironments }) => {
    const { data, error } = model.query;
    const actionError = model.actionError;
    return (
      <>
        {Boolean(data?.length) && (
          <ul
            className="mr-pipeline-environments"
            aria-label={t('pipelines.environments')}
          >
            {data?.map((environment) => (
              <MrPipelineEnvironment
                key={environment.id}
                environment={environment}
                model={model}
              />
            ))}
          </ul>
        )}
        {model.history && (
          <MrEnvironmentHistoryPopover
            key={model.history.environment.id}
            model={model}
          />
        )}
        {(actionError || error) && (
          <p className="mr-pipeline-environment-error" role="alert">
            {actionError || t('pipelines.couldNotLoadEnvironments')}
          </p>
        )}
      </>
    );
  },
);
