import { compareShallow, reaction } from '@xmob/core';
import { VM } from '@/shared/lib/view-models/vm';
import { IssueAction } from './issue-action';
import { IssueResource } from './issue-resource';

export class IssueViewModel<Props extends AnyObject> extends VM<Props> {
  private readonly subscriptions: Array<() => void> = [];

  protected watch<T>(
    key: () => readonly unknown[],
    load: (signal: AbortSignal) => Promise<T>,
  ) {
    const resource = new IssueResource(load);
    this.subscriptions.push(() => {
      const signal = this.unmountSignal;
      reaction(key, resource.reset, {
        signal,
        fireImmediately: true,
        equals: compareShallow,
      });
      signal.addEventListener('abort', () => resource.dispose(), {
        once: true,
      });
    });
    return resource;
  }

  protected createAction() {
    return new IssueAction(() => this.unmountSignal);
  }

  protected override willMount() {
    for (const subscribe of this.subscriptions) subscribe();
  }
}
