import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';

export class IssueResource<T> {
  @observableRef accessor data: T | undefined;
  @observableRef accessor error: unknown;
  @observable accessor loading = true;
  private request?: AbortController;

  constructor(private readonly load: (signal: AbortSignal) => Promise<T>) {}

  @actionBound
  reset() {
    this.data = undefined;
    this.reload();
  }

  @actionBound
  reload() {
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    this.loading = true;
    this.error = undefined;

    void this.load(request.signal).then(
      (data) => {
        if (request.signal.aborted) return;
        runInAction(() => {
          this.data = data;
          this.loading = false;
        });
      },
      (error: unknown) => {
        if (request.signal.aborted) return;
        runInAction(() => {
          this.error = error;
          this.loading = false;
        });
      },
    );
  }

  dispose() {
    this.request?.abort();
  }
}
