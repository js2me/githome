import { withPropsViewModel } from 'mobx-view-model-solid';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { PipelineHistoryRunVM } from '../../../model/commits/history-run';
import { PipelineCommitSha } from './commit-sha';
export const PipelineHistoryRun = withPropsViewModel(
  PipelineHistoryRunVM,
  ({ model }) => {
    return (
      <li class="pipeline-manager-run">
        <button
          type="button"
          class="pipeline-manager-run-select pipeline-manager-run-line"
          data-pipeline-id={model.payload.item.id}
          title={model.message || model.payload.item.name}
          aria-current={model.payload.selected ? 'true' : undefined}
          onClick={model.payload.item.open}
        >
          <span class="font-mono font-semibold">#{model.payload.item.id}</span>
          <PipelineStatus status={model.payload.item.status} />
        </button>
        {model.subject && (
          <span class="truncate text-fg-muted text-xs">
            {model.payload.item.name}
          </span>
        )}
        <div class="pipeline-manager-run-info">
          <span class={model.subject ? 'truncate text-fg-default' : 'truncate'}>
            {model.subject || model.payload.item.name}
          </span>
          {model.payload.item.sha && (
            <PipelineCommitSha
              sha={model.payload.item.sha}
              href={model.payload.item.commitFilesHref}
            />
          )}
        </div>
      </li>
    );
  },
);
