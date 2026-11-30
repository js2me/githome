import { observer } from 'mobx-react-lite';
import { type ReactNode, useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message';
import { PipelineCard } from './card';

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
    provider = 'gitlab',
  }: {
    cards: readonly PipelineRunItem[];
    loading: boolean;
    empty: boolean;
    error: boolean;
    children?: ReactNode;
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
        {cards.map(({ key, id, status, href, name, open }) => (
          <PipelineCard
            key={key}
            id={id}
            status={status}
            href={href}
            label={name}
            onOpen={open}
            provider={provider}
          />
        ))}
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
