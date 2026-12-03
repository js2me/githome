import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineRelationCard } from './pipeline-relation-card';
import './pipeline-relations.css';

export const PipelineRelations = observer(
  ({ model }: { model: PipelineDetailsDialogVM }) => {
    const { upstream, downstream } = model;
    if (!upstream && !downstream.length) return null;

    return (
      <div className="pipeline-relations">
        {upstream && (
          <section aria-label={t('pipelines.upstream')}>
            <h3>{t('pipelines.upstream')}</h3>
            <ul className="pipeline-relations-list">
              <PipelineRelationCard
                details={model}
                pipeline={upstream}
                name={upstream.job_name}
                upstream
              />
            </ul>
          </section>
        )}
        {downstream.length > 0 && (
          <section aria-label={t('pipelines.downstream')}>
            <h3>{t('pipelines.downstream')}</h3>
            <ul className="pipeline-relations-list">
              {downstream.map(({ name, pipeline }) => (
                <PipelineRelationCard
                  key={`${name}/${pipeline.id}`}
                  details={model}
                  name={name}
                  pipeline={pipeline}
                />
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  },
);
