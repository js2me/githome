import { observable } from '@xmob/core';
import { blockHistoryWhile } from 'mobx-location-history';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';

export abstract class TeamMutationVM<
  Props extends AnyObject,
> extends WorkspaceVM<Props> {
  @observable accessor pending = false;

  protected override willMount() {
    // Cancelling navigation here avoids hiding a write in progress, including
    // the permission check immediately before granting access.
    blockHistoryWhile(() => this.pending, {
      history: this.globals.history,
      signal: this.unmountSignal,
      blocker: () => {},
    });
  }
}
