import { withPropsViewModel } from 'mobx-view-model-react';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { PipelineHistoryRunVM } from '../../../model/commits/history-run';
import { PipelineCommitSha } from './commit-sha';

export const PipelineHistoryRun = withPropsViewModel(
  PipelineHistoryRunVM,
  ({ model }) => {
    const { item, selected } = model.payload;
    const { id, name, status, sha, open } = item;
    const subject = model.subject;
    return (
      <li className="pipeline-manager-run">
        <button
          type="button"
          className="pipeline-manager-run-select pipeline-manager-run-line"
          data-pipeline-id={id}
          title={model.message || name}
          aria-current={selected ? 'true' : undefined}
          onClick={open}
        >
          <span className="font-mono font-semibold">#{id}</span>
          <PipelineStatus status={status} />
        </button>
        {subject && (
          <span className="truncate text-fg-muted text-xs">{name}</span>
        )}
        <div className="pipeline-manager-run-info">
          <span className={subject ? 'truncate text-fg-default' : 'truncate'}>
            {subject || name}
          </span>
          {sha && <PipelineCommitSha sha={sha} href={item.commitFilesHref} />}
        </div>
      </li>
    );
  },
);
