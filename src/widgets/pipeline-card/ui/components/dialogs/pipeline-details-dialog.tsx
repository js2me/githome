import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For } from 'solid-js';
import { Portal } from 'solid-js/web';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { Xmark } from '@/shared/lib/solid/icons';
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
    const titleId = createUniqueId();
    const tabId = createUniqueId();
    const manager = derived(() => Boolean(model.payload.manager));
    const gitlab = derived(() => model.payload.projectId != null);
    const showTests = derived(() => gitlab.value && model.tab === 'tests');
    const dialog = (
      <GlassDialog
        ref={model.dialog}
        aria-labelledby={titleId}
        {...(model.payload.manager && {
          closedby: 'closerequest',
        })}
        onClose={model.handleClose}
        className={
          model.payload.manager
            ? 'pipeline-manager max-w-none overflow-hidden p-0 open:flex open:flex-col'
            : 'max-h-[calc(100vh-80px)] w-[min(76rem,calc(100%-1.5rem))] max-w-none overflow-hidden p-0 open:flex open:flex-col'
        }
      >
        <header class="flex shrink-0 items-start justify-between gap-3 border-[var(--glass-border)] border-b px-4 py-3 sm:px-5 sm:py-4">
          <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h2
              id={titleId}
              class="break-words font-semibold text-lg tracking-tight"
            >
              {model.payload.manager?.heading ??
                t('pipelines.pipelineNumber', {
                  id: model.pipelineId,
                })}
            </h2>
            {!model.payload.manager &&
              !model.related.target &&
              model.payload.kindLabel && (
                <span class="text-fg-muted text-xs">
                  {model.payload.kindLabel}
                </span>
              )}
            {!model.payload.manager && model.pipeline?.status && (
              <PipelineStatus status={model.pipeline.status} />
            )}
          </div>
          <button
            ref={(element) => bindElement(element, () => model.closeButton)}
            type="button"
            class="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
            aria-label={t('pipelines.closePipelineDetails')}
            onClick={model.close}
          >
            <Xmark className="size-4" aria-hidden="true" />
          </button>
        </header>
        <div
          class={model.payload.manager ? 'pipeline-manager-layout' : 'contents'}
        >
          {model.payload.manager?.history}
          <div
            ref={(element) => bindElement(element, () => model.contents)}
            class="min-h-0 min-w-0 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 sm:py-4"
          >
            <PipelineDialogToolbar model={model} />
            {gitlab.value && <PipelineDetailsTabs model={model} id={tabId} />}
            <div
              id={gitlab.value ? `${tabId}-panel` : undefined}
              role={gitlab.value ? 'tabpanel' : undefined}
              aria-labelledby={
                gitlab.value ? `${tabId}-${model.tab}` : undefined
              }
              class="min-w-0 space-y-3"
            >
              {showTests.value ? (
                model.projectId != null && (
                  <For each={[model.runKey]}>
                    {() => (
                      <PipelineTests
                        projectId={model.projectId!}
                        pipelineId={model.pipelineId}
                        summary={model.testReportSummary}
                        pipelineWebUrl={model.pipeline?.web_url}
                        sha={model.pipeline?.sha}
                      />
                    )}
                  </For>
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
    return (
      <>
        {manager.value ? (
          <Portal mount={document.body}>
            {
              <div class="pipeline-manager-layer">
                <button
                  type="button"
                  class="pipeline-manager-backdrop"
                  aria-hidden="true"
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={model.close}
                />
                {dialogs}
              </div>
            }
          </Portal>
        ) : (
          dialogs
        )}
      </>
    );
  },
);
