import { compareShallow, computed, observableRef, reaction } from '@xmob/core';
import { canCreateMergeRequest } from '@/features/manage-merge-request/model/composer/permissions';
import { initialBranches } from '@/features/manage-merge-request/model/composer/routing';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { RepositoryPageVM } from '../../../model/vm';
import { MrBulkSelection } from './bulk-selection';
import { MrList } from './mr-list';

export class MergeRequestsPageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  @observableRef accessor mrList: MrList | null = null;
  readonly bulk = new MrBulkSelection(this);

  @computed
  get projectId() {
    return this.parentViewModel.projectId;
  }

  @computed
  get selectedProject() {
    return this.parentViewModel.selectedProject;
  }

  @computed
  get initialBranches() {
    return initialBranches(this.globals.query.data);
  }

  @computed
  get canCreate() {
    return canCreateMergeRequest(this.selectedProject);
  }

  @computed
  get mergeRequestIid() {
    return this.parentViewModel.mergeRequestIid;
  }

  protected willMount() {
    this.mrList = new MrList(this);
    reaction(
      () => {
        const connection = this.globals.stores.settings.activeConnection;
        return [
          this.projectId,
          connection?.id,
          connection?.gitlabUrl,
          connection?.credentialsRevision,
        ] as const;
      },
      this.bulk.reset,
      { equals: compareShallow, signal: this.unmountSignal },
    );
    this.mrList.keyboard.connect(window, this.unmountSignal);
  }
}
