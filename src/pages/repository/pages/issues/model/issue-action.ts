import { action, observable, observableRef, runInAction } from '@xmob/core';

export class IssueAction {
  @observable accessor pending = false;
  @observableRef accessor error: unknown;

  constructor(private readonly getSignal: () => AbortSignal) {}

  @action
  async run<T>(execute: () => Promise<T>, onSuccess?: (value: T) => void) {
    const signal = this.getSignal();
    if (this.pending || signal.aborted) return;
    this.pending = true;
    this.error = undefined;
    try {
      const value = await execute();
      if (!signal.aborted) onSuccess?.(value);
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = error;
        });
    } finally {
      runInAction(() => {
        this.pending = false;
      });
    }
  }
}
