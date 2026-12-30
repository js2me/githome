import { actionBound, computed } from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { GitLabGroupDC } from '@/shared/api/gitlab/data-contracts';
import { createGroupContentsQuery } from '@/shared/api/gitlab/queries/groups';
import type { GroupPageVM } from './vm';

type GroupBranchProps = {
  group: GitLabGroupDC;
  depth: number;
};

export class GroupBranchVM extends WorkspaceVM<
  GroupBranchProps,
  GroupPageVM | GroupBranchVM
> {
  private get tree(): GroupPageVM {
    const parent = this.parentViewModel;
    return parent instanceof GroupBranchVM ? parent.tree : parent;
  }

  readonly contents = createGroupContentsQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => (this.expanded ? { groupId: this.payload.group.id } : false),
  });

  @computed
  get expanded() {
    const { group } = this.payload;
    return this.tree.expanded.has(group.id);
  }

  @actionBound
  toggle() {
    const { group } = this.payload;
    this.tree.toggleGroup(group.id);
  }
}
