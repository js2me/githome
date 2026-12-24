import { t } from '@/shared/lib/i18n';
import type { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineRelationCard } from './pipeline-relation-card';
import './pipeline-relations.css';
export const PipelineRelations = ({
  model,
}: {
  model: PipelineDetailsDialogVM;
}) => {
  return (
    <>
      {(() => {
        if (!model.upstream && !model.downstream.length) return null;
        return (
          <div class="pipeline-relations">
            {model.upstream && (
              <section aria-label={t('pipelines.upstream')}>
                <h3>{t('pipelines.upstream')}</h3>
                <ul class="pipeline-relations-list">
                  <PipelineRelationCard
                    details={model}
                    pipeline={model.upstream}
                    name={model.upstream.job_name}
                    upstream
                  />
                </ul>
              </section>
            )}
            {model.downstream.length > 0 && (
              <section aria-label={t('pipelines.downstream')}>
                <h3>{t('pipelines.downstream')}</h3>
                <ul class="pipeline-relations-list">
                  {model.downstream.map(({ name, pipeline }) => (
                    <PipelineRelationCard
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
      })()}
    </>
  );
};
