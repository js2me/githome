import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { searchApprovers } from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/candidates';
import type {
  Access,
  Approver,
  Scope,
} from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/contracts';

export class ApprovalSearch {
  @observable accessor query = '';
  @observable accessor kind: Approver['kind'] = 'user';
  @observable accessor busy = false;
  @observable accessor failed = false;
  @observableRef accessor results: Approver[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private controller?: AbortController;

  constructor(
    private readonly scope: Scope,
    signal: AbortSignal,
  ) {
    signal.addEventListener('abort', this.reset, { once: true });
  }
  @actionBound reset() {
    clearTimeout(this.timer);
    this.controller?.abort();
    this.results = [];
    this.query = '';
    this.kind = 'user';
    this.busy = false;
    this.failed = false;
  }
  @actionBound find(
    access: Access | undefined,
    kind: Approver['kind'],
    value: string,
  ) {
    this.reset();
    if (!access) return;
    this.query = value;
    this.kind = kind;
    if (!value.trim()) return;
    const controller = new AbortController();
    this.controller = controller;
    this.busy = true;
    this.timer = setTimeout(async () => {
      const { signal } = controller;
      try {
        const results = await searchApprovers(
          this.scope,
          access,
          kind,
          value,
          signal,
        );
        if (!signal.aborted)
          runInAction(() => {
            this.results = results;
          });
      } catch {
        if (!signal.aborted)
          runInAction(() => {
            this.failed = true;
          });
      } finally {
        if (!signal.aborted)
          runInAction(() => {
            this.busy = false;
          });
      }
    }, 240);
  }
}
