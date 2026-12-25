import { createUniqueId, type JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { PipelineRunItem } from '../../../model/commits/history-run';
import { PipelineCard } from '../..';
export const PipelinesSection = (props: {
  cards: readonly PipelineRunItem[];
  loading: boolean;
  empty: boolean;
  error: boolean;
  children?: JSX.Element;
  renderCard?: (item: PipelineRunItem, index: number) => JSX.Element;
  provider?: 'github' | 'gitlab';
}) => {
  const titleId = createUniqueId();
  return (
    <section
      class="grid min-w-0 gap-2"
      aria-labelledby={titleId}
      data-request-pipelines
    >
      <h2 id={titleId} class="font-semibold text-fg-muted text-sm">
        {t('pipelines.pipelines')}
      </h2>
      {props.cards.map((card, index) =>
        props.renderCard ? (
          props.renderCard(card, index)
        ) : (
          <PipelineCard
            id={card.id}
            status={card.status}
            href={card.href}
            label={card.name}
            onOpen={card.open}
            provider={props.provider}
          />
        ),
      )}
      {props.error ? (
        <StatusMessage error>
          {t('pipelines.couldNotLoadAllPipelines')}
        </StatusMessage>
      ) : (
        props.empty && (
          <p class="text-fg-muted text-xs">
            {t(props.loading ? 'common.loading' : 'workbench.noChecks')}
          </p>
        )
      )}
      {props.children}
    </section>
  );
};
