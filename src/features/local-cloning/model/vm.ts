import { actionBound, observable, runInAction } from 'mobx';
import type { LocalCopiesContext } from '@/features/local-copies/model/context';
import { localError } from '@/features/local-copies/model/context';
import { createMergeRequestNavItemId } from '@/features/workspace-navigation/model/merge-requests/merge-request-nav';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { localCloningApi } from '@/shared/lib/local-copies/platform';
import { cloneLocalProject } from './clone';

export interface CloneMergeRequestPayload {
  context: LocalCopiesContext | null;
  request: GitLabMergeRequestDC;
}

export class CloneMergeRequestVM extends WorkspaceVM<CloneMergeRequestPayload> {
  @observable accessor busy = false;
  @observable accessor error = '';
  @observable accessor path = '';

  get available() {
    return Boolean(
      this.payload.context &&
        localCloningApi() &&
        this.payload.request.source_project_id !== null,
    );
  }

  @actionBound async clone() {
    const { context, request } = this.payload;
    if (this.busy || !context || !this.available) return;
    this.busy = true;
    this.error = '';
    this.path = '';
    try {
      const { connection, project } = context;
      const entry = await cloneLocalProject(
        context,
        this.unmountSignal,
        request,
      );
      if (!entry || this.unmountSignal.aborted) return;
      const navigation = this.globals.navigation.mergeRequests;
      runInAction(() => {
        navigation.reviewSession(
          createMergeRequestNavItemId({
            connectionId: connection.id,
            projectId: project.id,
            mergeRequestIid: request.iid,
          }),
        ).localCopyId = entry.id;
        this.path = entry.path;
      });
    } catch (error) {
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.error = localError(error);
        });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}
