import { actionBound, computed, observable, runInAction } from '@xmob/core';
import { type GitLabPipelineRelationDC, gitlabApi } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import type { PipelineDetailsDialogVM } from './details-dialog';

export interface PipelineRelationCardProps {
  pipeline: GitLabPipelineRelationDC;
  name?: string;
  upstream?: boolean;
}

type RelationAction = 'cancel' | 'retry';

export class PipelineRelationCardVM extends VM<
  PipelineRelationCardProps,
  PipelineDetailsDialogVM
> {
  @observable accessor pending: RelationAction | null = null;
  @observable accessor error: string | null = null;

  @computed get project() {
    return this.parentViewModel.related.projectFor(this.payload.pipeline);
  }

  @computed get action(): RelationAction | null {
    const { pipeline, upstream } = this.payload;
    if (upstream || this.project === undefined) return null;
    return pipeline.action === 'cancel' || pipeline.action === 'retry'
      ? pipeline.action
      : null;
  }

  @actionBound
  async runAction() {
    const { pipeline } = this.payload;
    const project = this.project;
    const action = this.action;
    const connection = this.globals.stores.settings.activeConnection;
    const signal = this.unmountSignal;
    if (!connection || !action || project === undefined || this.pending) return;

    this.pending = action;
    this.error = null;
    try {
      const send =
        action === 'cancel'
          ? gitlabApi.cancelPipeline
          : gitlabApi.retryPipeline;
      await send(connection, project, pipeline.id, signal);
      if (!signal.aborted) await this.parentViewModel.refreshGraph();
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error =
            error instanceof Error
              ? error.message
              : t('common.couldNotCompleteTheAction');
        });
    } finally {
      runInAction(() => {
        this.pending = null;
      });
    }
  }
}
