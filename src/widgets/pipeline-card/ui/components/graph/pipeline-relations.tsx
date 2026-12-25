import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineRelationCard } from './pipeline-relation-card';
import './pipeline-relations.css';
export const PipelineRelations = () => {
  const model = useViewModel(PipelineDetailsDialogVM);

  return (
    <>
      {(model.upstream || model.downstream.length > 0) && (
        <div class="pipeline-relations">
          {model.upstream && (
            <section aria-label={t('pipelines.upstream')}>
              <h3>{t('pipelines.upstream')}</h3>
              <ul class="pipeline-relations-list">
                <PipelineRelationCard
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
                  <PipelineRelationCard name={name} pipeline={pipeline} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
};
