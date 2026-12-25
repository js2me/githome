import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { MergeRequestEnvironments } from '../../../../model/pipelines/merge-request-environments';
import { MrEnvironmentHistoryPopover } from './mr-environment-history-popover';
import { MrPipelineEnvironment } from './mr-pipeline-environment';
export const MrPipelineEnvironments = ({
  model,
}: {
  model: MergeRequestEnvironments;
}) => {
  return (
    <>
      {Boolean(model.query.data?.length) && (
        <ul
          class="mr-pipeline-environments"
          aria-label={t('pipelines.environments')}
        >
          <For each={model.query.data}>
            {(environment) => (
              <MrPipelineEnvironment environment={environment} model={model} />
            )}
          </For>
        </ul>
      )}
      <Show when={model.history?.environment.id} keyed>
        <MrEnvironmentHistoryPopover model={model} />
      </Show>
      {(model.actionError || model.query.error) && (
        <p class="mr-pipeline-environment-error" role="alert">
          {model.actionError || t('pipelines.couldNotLoadEnvironments')}
        </p>
      )}
    </>
  );
};
