import { Xmark } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { useId } from 'react';
import { createPortal } from 'react-dom';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { PipelineDetailsDialogVM } from '../../../model/details-dialog';
import { PipelineDetailsTabs } from '../tabs/pipeline-details-tabs';
import { PipelineDialogToolbar } from '../tabs/pipeline-dialog-toolbar';
import { PipelineJobsPanel } from '../tabs/pipeline-jobs-panel';
import { PipelineTests } from '../test-reports/pipeline-tests';
import { PipelineJobDialog } from './pipeline-job-dialog';
import '../../pipeline-manager.css';

export const PipelineDetailsDialog = withPropsViewModel(
  PipelineDetailsDialogVM,
  ({ model }) => {
    const { kindLabel, manager } = model.payload;
    const titleId = useId();
    const tabId = useId();
    const { pipeline, pipelineId, projectId, related } = model;
    const gitlab = model.payload.projectId != null;
    const showTests = gitlab && model.tab === 'tests';

    const dialog = (
      <GlassDialog
        ref={model.dialog}
        aria-labelledby={titleId}
        {...(manager && { closedby: 'closerequest' })}
        onClose={model.handleClose}
        className={
          manager
            ? 'pipeline-manager max-w-none overflow-hidden p-0 open:flex open:flex-col'
            : 'max-h-[calc(100vh-80px)] w-[min(76rem,calc(100%-1.5rem))] max-w-none overflow-hidden p-0 open:flex open:flex-col'
        }
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-[var(--glass-border)] border-b px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h2
              id={titleId}
              className="break-words font-semibold text-lg tracking-tight"
            >
              {manager?.heading ??
                t('pipelines.pipelineNumber', { id: pipelineId })}
            </h2>
            {!manager && !related.target && kindLabel && (
              <span className="text-fg-muted text-xs">{kindLabel}</span>
            )}
            {!manager && pipeline?.status && (
              <PipelineStatus status={pipeline.status} />
            )}
          </div>
          <button
            ref={model.closeButton}
            type="button"
            className="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
            aria-label={t('pipelines.closePipelineDetails')}
            onClick={model.close}
          >
            <Xmark className="size-4" aria-hidden />
          </button>
        </header>
        <div className={manager ? 'pipeline-manager-layout' : 'contents'}>
          {manager?.history}
          <div
            ref={model.contents}
            className="min-h-0 min-w-0 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 sm:py-4"
          >
            <PipelineDialogToolbar model={model} />
            {gitlab && <PipelineDetailsTabs model={model} id={tabId} />}
            <div
              id={gitlab ? `${tabId}-panel` : undefined}
              role={gitlab ? 'tabpanel' : undefined}
              aria-labelledby={gitlab ? `${tabId}-${model.tab}` : undefined}
              className="min-w-0 space-y-3"
            >
              {showTests ? (
                projectId != null && (
                  <PipelineTests
                    key={model.runKey}
                    projectId={projectId}
                    pipelineId={pipelineId}
                    summary={model.testReportSummary}
                    pipelineWebUrl={pipeline?.web_url}
                    sha={pipeline?.sha}
                  />
                )
              ) : (
                <PipelineJobsPanel model={model} />
              )}
            </div>
          </div>
        </div>
      </GlassDialog>
    );
    const dialogs = (
      <>
        {dialog}
        <PipelineJobDialog model={model} />
      </>
    );

    return manager
      ? createPortal(
          <div className="pipeline-manager-layer">
            <button
              type="button"
              className="pipeline-manager-backdrop"
              aria-hidden="true"
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={model.close}
            />
            {dialogs}
          </div>,
          document.body,
        )
      : dialogs;
  },
);
