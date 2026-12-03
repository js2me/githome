import { observer } from 'mobx-react-lite';
import { Fragment, type ReactNode, useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { PipelineCard } from '../..';

export interface PipelineRunItem {
  key: string;
  id: number;
  name: string;
  status: string;
  href?: string;
  sha?: string;
  open: () => void;
}

export const PipelinesSection = observer(
  ({
    cards,
    loading,
    empty,
    error,
    children,
    renderCard,
    provider = 'gitlab',
  }: {
    cards: readonly PipelineRunItem[];
    loading: boolean;
    empty: boolean;
    error: boolean;
    children?: ReactNode;
    renderCard?: (item: PipelineRunItem, index: number) => ReactNode;
    provider?: 'github' | 'gitlab';
  }) => {
    const titleId = useId();
    return (
      <section
        className="grid min-w-0 gap-2"
        aria-labelledby={titleId}
        data-request-pipelines
      >
        <h2 id={titleId} className="font-semibold text-fg-muted text-sm">
          {t('pipelines.pipelines')}
        </h2>
        {cards.map((card, index) =>
          renderCard ? (
            <Fragment key={card.key}>{renderCard(card, index)}</Fragment>
          ) : (
            <PipelineCard
              key={card.key}
              id={card.id}
              status={card.status}
              href={card.href}
              label={card.name}
              onOpen={card.open}
              provider={provider}
            />
          ),
        )}
        {error ? (
          <StatusMessage error>
            {t('pipelines.couldNotLoadAllPipelines')}
          </StatusMessage>
        ) : (
          empty && (
            <p className="text-fg-muted text-xs">
              {t(loading ? 'common.loading' : 'workbench.noChecks')}
            </p>
          )
        )}
        {children}
      </section>
    );
  },
);
