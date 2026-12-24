import { createUniqueId, type JSX, mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { PipelineRunItem } from '../../../model/commits/history-run';
import { PipelineCard } from '../..';
export const PipelinesSection = (_props: {
  cards: readonly PipelineRunItem[];
  loading: boolean;
  empty: boolean;
  error: boolean;
  children?: JSX.Element;
  renderCard?: (item: PipelineRunItem, index: number) => JSX.Element;
  provider?: 'github' | 'gitlab';
}) => {
  const _values = mergeProps(
    {
      provider: 'gitlab' as const,
    },
    _props,
  );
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
      {_values.cards.map((card, index) =>
        _values.renderCard ? (
          _values.renderCard(card, index)
        ) : (
          <PipelineCard
            id={card.id}
            status={card.status}
            href={card.href}
            label={card.name}
            onOpen={card.open}
            provider={_values.provider}
          />
        ),
      )}
      {_values.error ? (
        <StatusMessage error>
          {t('pipelines.couldNotLoadAllPipelines')}
        </StatusMessage>
      ) : (
        _values.empty && (
          <p class="text-fg-muted text-xs">
            {t(_values.loading ? 'common.loading' : 'workbench.noChecks')}
          </p>
        )
      )}
      {_values.children}
    </section>
  );
};
