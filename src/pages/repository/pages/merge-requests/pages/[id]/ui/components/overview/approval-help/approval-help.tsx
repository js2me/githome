import type { JSX } from 'solid-js';
import { createMemo } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { CircleQuestion } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import type { MrMetadataEditor } from '../../../../model/metadata/editor';
import './approval-help.css';

const candidateLimit = 3;
export const ApprovalHelp = (props: {
  model: MrMetadataEditor;
  enabled: boolean;
  children: JSX.Element;
  progress: JSX.Element;
}) => {
  const model = props.model;
  const label = createMemo(() => t('review.approvalHelpTitle'));
  const open = () => props.enabled && model.approvalHelpOpen;
  const rules = () => (open() ? model.outstandingApprovalRules : []);

  const noCandidates = createMemo(() => t('review.approvalHelpNoCandidates'));
  return (
    <Popup isOpen={open()} onClose={model.closeApprovalHelp}>
      <div class="mr-approval-summary-row flex items-center gap-2 text-fg-muted text-sm">
        <span class="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          {props.children}
          {props.enabled && (
            <Popup.Trigger>
              {(ref) => (
                <button
                  ref={(element) => bindElement(element, () => ref)}
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={open()}
                  aria-label={label()}
                  class="relative inline-flex size-[1em] shrink-0 items-center justify-center rounded-full text-fg-muted after:absolute after:-inset-1 hover:text-fg-default"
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
                  <CircleQuestion aria-hidden="true" className="size-full" />
                </button>
              )}
            </Popup.Trigger>
          )}
        </span>
        {props.progress}
      </div>
      <Popup.Panel
        ariaLabel={label()}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') model.keepApprovalHelpOpen();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') model.scheduleApprovalHelpClose();
        }}
        className={cn(
          'mr-approval-help max-h-[min(18rem,40dvh)] w-[min(19rem,calc(100cqi-4.75rem))] overflow-y-auto overscroll-contain',
          model.approvalHelpAbove && 'mr-approval-help--above',
        )}
      >
        <h3 class="mb-2 font-semibold text-fg-default text-sm">{label()}</h3>
        {rules().length > 0 && (
          <ul class="divide-y divide-[var(--glass-border)]">
            {rules().map((rule) => {
              const names = rule.candidates.map(({ name }) => name);
              const overflow = names.length - candidateLimit;
              return (
                <li class="space-y-0.5 py-1.5 first:pt-0 last:pb-0">
                  <div class="flex items-start justify-between gap-2">
                    <span class="min-w-0 font-medium text-fg-default text-sm [overflow-wrap:anywhere]">
                      {rule.name}
                    </span>
                    <span class="shrink-0 rounded-md bg-[var(--glass-hover)] px-1.5 py-0.5 text-fg-muted text-xs tabular-nums">
                      {t('review.approvalHelpRemaining', {
                        count: rule.remaining,
                      })}
                    </span>
                  </div>
                  <p class="text-fg-muted text-xs [overflow-wrap:anywhere]">
                    {names.length
                      ? names.slice(0, candidateLimit).join(', ')
                      : noCandidates()}
                    {overflow > 0 && (
                      <span
                        title={names.slice(candidateLimit).join(', ')}
                        class="ms-1 whitespace-nowrap"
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
        {model.approvalState.isError ? (
          <p role="alert" class="text-[var(--color-danger-fg)] text-xs">
            {t('mrMetadata.loadError')}{' '}
            <button
              type="button"
              class="text-fg-link underline"
              onClick={() => void model.approvalState.refetch()}
            >
              {t('common.retry')}
            </button>
          </p>
        ) : (
          !rules().length && (
            <p role="status" class="text-fg-muted text-xs">
              {model.approvalState.isLoading
                ? t('common.loading')
                : noCandidates()}
            </p>
          )
        )}
      </Popup.Panel>
    </Popup>
  );
};
