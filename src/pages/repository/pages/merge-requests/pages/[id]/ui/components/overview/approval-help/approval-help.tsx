import { CircleQuestion } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { Popup } from '@/shared/ui/popup/ui';
import type { MrMetadataEditor } from '../../../../model/metadata/editor';
import './approval-help.css';

const candidateLimit = 3;

export const ApprovalHelp = observer(
  ({
    model,
    enabled,
    children,
    progress,
  }: {
    model: MrMetadataEditor;
    enabled: boolean;
    children: ReactNode;
    progress: ReactNode;
  }) => {
    const label = t('review.approvalHelpTitle');
    const open = enabled && model.approvalHelpOpen;
    const rules = open ? model.outstandingApprovalRules : [];
    const state = model.approvalState;
    const noCandidates = t('review.approvalHelpNoCandidates');

    return (
      <Popup isOpen={open} onClose={model.closeApprovalHelp}>
        <div className="mr-approval-summary-row flex items-center gap-2 text-fg-muted text-sm">
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            {children}
            {enabled && (
              <Popup.Trigger>
                {(ref) => (
                  <button
                    ref={ref}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-label={label}
                    className="relative inline-flex size-[1em] shrink-0 items-center justify-center rounded-full text-fg-muted after:absolute after:-inset-1 hover:text-fg-default"
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse')
                        model.hoverApprovalHelp(event.currentTarget);
                    }}
                    onPointerLeave={(event) => {
                      if (event.pointerType === 'mouse')
                        model.scheduleApprovalHelpClose();
                    }}
                    onClick={(event) =>
                      model.toggleApprovalHelp(event.currentTarget)
                    }
                  >
                    <CircleQuestion aria-hidden className="size-full" />
                  </button>
                )}
              </Popup.Trigger>
            )}
          </span>
          {progress}
        </div>
        <Popup.Panel
          ariaLabel={label}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse') model.keepApprovalHelpOpen();
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse')
              model.scheduleApprovalHelpClose();
          }}
          className={cn(
            'mr-approval-help max-h-[min(18rem,40dvh)] w-[min(19rem,calc(100cqi-4.75rem))] overflow-y-auto overscroll-contain',
            model.approvalHelpAbove && 'mr-approval-help--above',
          )}
        >
          <h3 className="mb-2 font-semibold text-fg-default text-sm">
            {label}
          </h3>
          {rules.length > 0 && (
            <ul className="divide-y divide-[var(--glass-border)]">
              {rules.map((rule) => {
                const names = rule.candidates.map(({ name }) => name);
                const overflow = names.length - candidateLimit;
                return (
                  <li
                    key={rule.id}
                    className="space-y-0.5 py-1.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 font-medium text-fg-default text-sm [overflow-wrap:anywhere]">
                        {rule.name}
                      </span>
                      <span className="shrink-0 rounded-md bg-[var(--glass-hover)] px-1.5 py-0.5 text-fg-muted text-xs tabular-nums">
                        {t('review.approvalHelpRemaining', {
                          count: rule.remaining,
                        })}
                      </span>
                    </div>
                    <p className="text-fg-muted text-xs [overflow-wrap:anywhere]">
                      {names.length
                        ? names.slice(0, candidateLimit).join(', ')
                        : noCandidates}
                      {overflow > 0 && (
                        <span
                          title={names.slice(candidateLimit).join(', ')}
                          className="ms-1 whitespace-nowrap"
                        >
                          +{overflow}
                        </span>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          {state.isError ? (
            <p role="alert" className="text-[var(--color-danger-fg)] text-xs">
              {t('mrMetadata.loadError')}{' '}
              <button
                type="button"
                className="text-fg-link underline"
                onClick={() => void state.refetch()}
              >
                {t('common.retry')}
              </button>
            </p>
          ) : (
            !rules.length && (
              <p role="status" className="text-fg-muted text-xs">
                {state.isLoading ? t('common.loading') : noCandidates}
              </p>
            )
          )}
        </Popup.Panel>
      </Popup>
    );
  },
);
