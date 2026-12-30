import { computed, observableRef } from '@xmob/core';
import { canCreateMergeRequest } from '@/features/manage-merge-request/model/composer/permissions';
import { initialBranches } from '@/features/manage-merge-request/model/composer/routing';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { RepositoryPageVM } from '../../../model/vm';
import { MrList } from './mr-list';

export class MergeRequestsPageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  @observableRef accessor mrList: MrList | null = null;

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
    this.mrList.keyboard.connect(window, this.unmountSignal);
  }
}
