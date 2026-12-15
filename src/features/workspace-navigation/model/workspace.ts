import type { AnyViewModel, AnyViewModelSimple } from 'mobx-view-model';
import type { AutoCloseStore } from '@/entities/gitlab-merge-requests/model/auto-close/store';
import type { Repository } from '@/entities/gitlab-repositories/model/repository';
import type { NotificationStore } from '@/entities/notifications/model/store';
import type { NavTreeStore } from '@/shared/lib/navigation/nav-tree';
import type { Router } from '@/shared/lib/navigation/router';
import { VM } from '@/shared/lib/view-models/vm';
import type { Globals } from '@/shared/model/globals';
import type { IssueNavAdapter } from './issues/issue-nav';
import type { MergeRequestNavAdapter } from './merge-requests/merge-request-nav';
import type { PipelinesNavAdapter } from './pipelines/pipelines-nav';
import type { FilesNavAdapter } from './tabs/files-nav';
import type { ForgeNavAdapter } from './tabs/forge-nav';
import type { WorkspaceTabState } from './tabs/tab-state';

export interface Workspace
  extends Pick<Router, 'routes' | 'query' | 'history'>,
    Globals {
  readonly stores: Globals['stores'] & {
    readonly repository: Repository;
    readonly autoClose: AutoCloseStore;
    readonly navTree: NavTreeStore;
    readonly notifications: NotificationStore;
  };
  readonly navigation: {
    readonly issues: IssueNavAdapter;
    readonly forge: ForgeNavAdapter;
    readonly files: FilesNavAdapter;
    readonly tabState: WorkspaceTabState;
    readonly mergeRequests: MergeRequestNavAdapter;
    readonly pipelines: PipelinesNavAdapter;
  };
}

export class WorkspaceVM<
  Payload extends AnyObject = EmptyObject,
  Parent extends AnyViewModel | AnyViewModelSimple | null = null,
> extends VM<Payload, Parent, AnyObject, Workspace> {}
