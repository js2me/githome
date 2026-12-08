import { ArrowDown, ArrowsRotateRight, ArrowUp } from '@gravity-ui/icons';
import dockerIcon from 'material-icon-theme/icons/docker.svg';
import { withPropsViewModel } from 'mobx-view-model-react';
import type { CSSProperties } from 'react';
import { t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { JobLogVM } from '../../../model/job-log';
import { TraceRow } from '../job-trace/trace-row';
import { JobLogDiscussionDialog } from './job-log-discussion';
import '../job-trace/job-trace.css';

const control =
  'glass-control inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 font-semibold text-xs disabled:opacity-50';

export const JobLog = withPropsViewModel(JobLogVM, ({ model }) => {
  const {
    text,
    lines,
    visibleLines,
    search,
    isAutoRefreshing,
    errorMessage,
    trace,
    discussion,
    pushedImage,
  } = model;
  const { name, dialogFilterRef } = model.payload;
  const pending = discussion.thread?.pending;
  const aiStatus = pending
    ? t(pending.phase === 'preparing' ? 'ai.preparing' : 'ai.running')
    : undefined;

  return (
    <div className="job-log min-w-0 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {isAutoRefreshing && (
          <span className="mr-auto text-fg-muted text-xs">
            {t('pipelines.jobLogAutoRefresh')}
          </span>
        )}
        <button
          className={control}
          type="button"
          aria-label={t('pipelines.refreshJobLog')}
          aria-disabled={trace.isFetching}
          onClick={model.refresh}
        >
          <ArrowsRotateRight className="size-3.5" aria-hidden />
          {t('pipelines.refresh')}
        </button>
        {text && (
          <CopyButton
            className={control}
            value={text}
            label={t('pipelines.copyJobLog')}
          />
        )}
        {discussion.available && (
          <button
            className={`${control}${pending ? 'border-brand bg-brand-tint text-brand-ink' : ''}`}
            type="button"
            aria-haspopup="dialog"
            aria-label={
              aiStatus ? `${t('ai.discuss')} · ${aiStatus}` : undefined
            }
            title={aiStatus}
            disabled={!discussion.canOpen}
            onClick={discussion.show}
          >
            <AiAgentIcon className="size-3.5" active={Boolean(pending)} />
            {t('ai.discuss')}
          </button>
        )}
        {(pushedImage || visibleLines.length > 0) && (
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            {pushedImage && (
              <CopyButton
                className={control}
                value={pushedImage}
                label={t('pipelines.image')}
                ariaLabel={t('pipelines.copyImage')}
                icon={<img src={dockerIcon} alt="" className="size-4" />}
              />
            )}
            {visibleLines.length > 0 &&
              ([false, true] as const).map((end) => {
                const label = t(
                  end ? 'pipelines.logJumpToEnd' : 'pipelines.logJumpToStart',
                );
                const Icon = end ? ArrowDown : ArrowUp;
                return (
                  <button
                    key={label}
                    type="button"
                    className={control}
                    aria-label={label}
                    title={label}
                    onClick={() => model.jumpTo(end)}
                  >
                    <Icon className="size-3.5" aria-hidden />
                  </button>
                );
              })}
          </div>
        )}
      </div>
      {(text || dialogFilterRef) && (
        <input
          ref={dialogFilterRef}
          data-find-field={dialogFilterRef ? '' : undefined}
          type="search"
          className="glass-input h-8 w-full rounded-md px-2 text-xs sm:max-w-sm"
          aria-label={t('pipelines.filterLogLines')}
          placeholder={t('pipelines.filterLogLines')}
          value={model.filter}
          onChange={(event) => model.setFilter(event.currentTarget.value)}
        />
      )}
      {errorMessage && (
        <p
          role={text || !isAutoRefreshing ? 'alert' : 'status'}
          className="text-[var(--color-danger-fg)] text-xs"
        >
          {errorMessage}
        </p>
      )}
      {visibleLines.length ? (
        <div
          ref={model.attachOutput}
          role="region"
          tabIndex={0}
          aria-label={t('pipelines.logForJob', { v1: name })}
          dir="ltr"
          className="job-trace max-h-[min(32rem,55dvh)] overflow-auto overscroll-contain rounded-lg font-mono text-xs leading-[1.55]"
          style={
            {
              '--trace-gutter': `calc(1.65rem + ${String(lines.length).length}ch + 0.85em)`,
            } as CSSProperties
          }
          onScroll={({ currentTarget }) => model.trackScroll(currentTarget)}
        >
          {visibleLines.map((line) => (
            <TraceRow
              key={line.number}
              line={line}
              search={search}
              collapsed={
                !search && !!line.section && model.isCollapsed(line.section)
              }
              onToggle={model.toggleSection}
            />
          ))}
        </div>
      ) : text ? (
        <p role="status" className="text-fg-muted text-xs">
          {t('pipelines.noMatchingLogLines')}
        </p>
      ) : !errorMessage ? (
        <p role="status" className="text-fg-muted text-xs">
          {trace.isLoading
            ? t('pipelines.loadingLog')
            : t('pipelines.theLogIsEmpty')}
        </p>
      ) : null}
      <JobLogDiscussionDialog discussion={discussion} name={name} />
    </div>
  );
});
