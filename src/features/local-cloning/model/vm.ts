import { actionBound, observable, runInAction } from 'mobx';
import type { LocalCopiesContext } from '@/features/local-copies/model/context';
import { localError } from '@/features/local-copies/model/context';
import { createMergeRequestNavItemId } from '@/features/workspace-navigation/model/merge-requests/merge-request-nav';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { cloneLocalProject } from './clone';

export class CloneMergeRequestVM extends WorkspaceVM<
  LocalCopiesContext & { request: GitLabMergeRequestDC }
> {
  @observable accessor busy = false;
  @observable accessor error = '';
  @observable accessor path = '';

  @actionBound async clone() {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.path = '';
    try {
      const { request, connection, project } = this.payload;
      const entry = await cloneLocalProject(
        this.payload,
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
