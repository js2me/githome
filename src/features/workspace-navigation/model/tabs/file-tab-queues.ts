import { actionBound, computed, observableRef } from '@xmob/core';

interface QueueSummary {
  tab: string;
  base: string | null;
  branch: string;
  count: number;
  sending: boolean;
}

interface CloseRequest {
  tabs: ReadonlySet<string>;
  queues: QueueSummary[];
  close: () => void;
  others: boolean;
}

// The Files route can unmount while its tab remains open. Navigation needs
// only the branch and operation counts, never file contents or credentials.
export class FileTabQueues {
  @observableRef private accessor read: () => QueueSummary[] = () => [];
  @observableRef accessor pending: CloseRequest | undefined;

  @actionBound register(read: () => QueueSummary[]) {
    this.read = read;
  }

  @computed private get queues() {
    return this.read().filter(({ count }) => count > 0);
  }

  @computed private get counts() {
    const counts = new Map<string, number>();
    for (const { tab, count } of this.queues)
      counts.set(tab, (counts.get(tab) ?? 0) + count);
    return counts;
  }

  count(tab: string) {
    return this.counts.get(tab) ?? 0;
  }

  @actionBound requestClose(
    tabs: ReadonlySet<string>,
    close: () => void,
    others = false,
  ) {
    if (this.pending) return;
    const queues = this.queues.filter(({ tab }) => tabs.has(tab));
    if (!queues.length) return close();
    this.pending = { tabs, queues, close, others };
  }

  @actionBound cancel() {
    this.pending = undefined;
  }

  @actionBound confirm() {
    const request = this.pending;
    if (!request) return;
    this.cancel();
    // Recheck after a background commit or account change. A confirmation
    // applies only to the queues that were shown when the prompt opened.
    const current = this.queues.filter(({ tab }) => request.tabs.has(tab));
    if (
      current.some(({ sending }) => sending) ||
      JSON.stringify(current) !== JSON.stringify(request.queues)
    )
      return;
    request.close();
  }
}
