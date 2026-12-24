import dockerIcon from 'material-icon-theme/icons/docker.svg';
import { withPropsViewModel } from 'mobx-view-model-solid';
import type { JSX } from 'solid-js';
import { createMemo } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  ArrowDown,
  ArrowsRotateRight,
  ArrowUp,
} from '@/shared/lib/solid/icons';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { JobLogVM } from '../../../model/job-log';
import { TraceRow } from '../job-trace/trace-row';
import { JobLogDiscussionDialog } from './job-log-discussion';
import '../job-trace/job-trace.css';

const control =
  'glass-control inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 font-semibold text-xs disabled:opacity-50';
export const JobLog = withPropsViewModel(JobLogVM, ({ model }) => {
  const showFilter = () => Boolean(model.text || model.payload.dialogFilterRef);

  const aiStatus = createMemo(() =>
    model.discussion.thread?.pending
      ? t(
          model.discussion.thread.pending.phase === 'preparing'
            ? 'ai.preparing'
            : 'ai.running',
        )
      : undefined,
  );
  return (
    <div class="job-log min-w-0 space-y-2">
      <div class="flex flex-wrap items-center gap-2">
        {model.isAutoRefreshing && (
          <span class="mr-auto text-fg-muted text-xs">
            {t('pipelines.jobLogAutoRefresh')}
          </span>
        )}
        <button
          class={control}
          type="button"
          aria-label={t('pipelines.refreshJobLog')}
          aria-disabled={model.trace.isFetching}
          onClick={model.refresh}
        >
          <ArrowsRotateRight className="size-3.5" aria-hidden="true" />
          {t('pipelines.refresh')}
        </button>
        {model.text && (
          <CopyButton
            className={control}
            value={model.text}
            label={t('pipelines.copyJobLog')}
          />
        )}
        {model.discussion.available && (
          <button
            class={`${control}${model.discussion.thread?.pending ? 'border-brand bg-brand-tint text-brand-ink' : ''}`}
            type="button"
            aria-haspopup="dialog"
            aria-label={
              aiStatus() ? `${t('ai.discuss')} · ${aiStatus()}` : undefined
            }
            title={aiStatus()}
            disabled={!model.discussion.canOpen}
            onClick={model.discussion.show}
          >
            <AiAgentIcon
              className="size-3.5"
              active={Boolean(model.discussion.thread?.pending)}
            />
            {t('ai.discuss')}
          </button>
        )}
        {(model.pushedImage || model.visibleLines.length > 0) && (
          <div class="ml-auto flex flex-wrap justify-end gap-2">
            {model.pushedImage && (
              <CopyButton
                className={control}
                value={model.pushedImage}
                label={t('pipelines.image')}
                ariaLabel={t('pipelines.copyImage')}
                icon={<img src={dockerIcon} alt="" class="size-4" />}
              />
            )}
            {model.visibleLines.length > 0 &&
              ([false, true] as const).map((end) => {
                const label = t(
                  end ? 'pipelines.logJumpToEnd' : 'pipelines.logJumpToStart',
                );
                const Icon = end ? ArrowDown : ArrowUp;
                return (
                  <button
                    type="button"
                    class={control}
                    aria-label={label}
                    title={label}
                    onClick={() => model.jumpTo(end)}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                  </button>
                );
              })}
          </div>
        )}
      </div>
      {showFilter() && (
        <input
          ref={(element) =>
            bindElement(element, () => model.payload.dialogFilterRef)
          }
          data-find-field={model.payload.dialogFilterRef ? '' : undefined}
          type="search"
          class="glass-input h-8 w-full rounded-md px-2 text-xs sm:max-w-sm"
          aria-label={t('pipelines.filterLogLines')}
          placeholder={t('pipelines.filterLogLines')}
          value={model.filter}
          onInput={(event) => model.setFilter(event.currentTarget.value)}
        />
      )}
      {model.errorMessage && (
        <p
          role={model.text || !model.isAutoRefreshing ? 'alert' : 'status'}
          class="text-[var(--color-danger-fg)] text-xs"
        >
          {model.errorMessage}
        </p>
      )}
      {model.visibleLines.length ? (
        <div
          ref={(element) => bindElement(element, () => model.attachOutput)}
          role="region"
          tabIndex={0}
          aria-label={t('pipelines.logForJob', {
            v1: model.payload.name,
          })}
          dir="ltr"
          class="job-trace max-h-[min(32rem,55dvh)] overflow-auto overscroll-contain rounded-lg font-mono text-xs leading-[1.55]"
          style={
            {
              '--trace-gutter': `calc(1.65rem + ${String(model.lines.length).length}ch + 0.85em)`,
            } as JSX.CSSProperties
          }
          onScroll={({ currentTarget }) => model.trackScroll(currentTarget)}
        >
          {model.visibleLines.map((line) => (
            <TraceRow
              line={line}
              search={model.search}
              collapsed={
                !model.search &&
                !!line.section &&
                model.isCollapsed(line.section)
              }
              onToggle={model.toggleSection}
            />
          ))}
        </div>
      ) : model.text ? (
        <p role="status" class="text-fg-muted text-xs">
          {t('pipelines.noMatchingLogLines')}
        </p>
      ) : !model.errorMessage ? (
        <p role="status" class="text-fg-muted text-xs">
          {model.trace.isLoading
            ? t('pipelines.loadingLog')
            : t('pipelines.theLogIsEmpty')}
        </p>
      ) : null}
      <JobLogDiscussionDialog
        discussion={model.discussion}
        name={model.payload.name}
      />
    </div>
  );
});
