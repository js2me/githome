import { observer } from 'mobx-react-lite';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import type { MergeRequestPipelines } from '../../../../model/pipelines/merge-request-pipelines';

export const MrPipelineLabel = observer(
  ({ model }: { model: MergeRequestPipelines }) => {
    const [entry] = model.cards;
    if (!entry) return null;

    const { id, status } = entry.pipeline;
    const label = t('pipelines.openPipelineDetails', {
      v1: id,
      v2: pipelineStatusLabel(status),
    });

    return (
      <button
        type="button"
        className="glass-control mr-pipeline-label inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs"
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        onClick={() => model.open(entry)}
      >
        <span className="inline-flex" aria-hidden>
          <PipelineStatus status={status} iconOnly compact />
        </span>
        {t('pipelines.pipeline2')}
      </button>
    );
  },
);
