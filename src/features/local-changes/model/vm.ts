import {
  actionBound,
  compareShallow,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import {
  copyScope,
  type LocalCopiesContext,
} from '@/features/local-copies/model/context';
import { matchesRequest } from '@/features/local-copies/model/match';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { ReviewFileTreeState } from '@/shared/lib/diff/review-session/tree';
import {
  listenForLocalGitRefresh,
  localCopiesApi,
} from '@/shared/lib/local-copies/platform';
import type {
  LocalChange,
  LocalCheckout,
  LocalCopiesApi,
} from '@/shared/lib/local-copies/types';
import { getLocalChange, loadLocalChange } from './patches';

interface LocalChangesContext extends LocalCopiesContext {
  request: GitLabMergeRequestDC;
}

interface CopyChanges {
  checkout: LocalCheckout;
  changes: LocalChange[];
}

export class LocalChanges {
  readonly fileTreeState = new ReviewFileTreeState();
  @observableRef accessor copies: CopyChanges[] = [];
  @observable accessor selectedId = '';
  @observable accessor active = false;
  @observableRef accessor changes: ReviewFileChange[] = [];
  @observable accessor refreshing = false;
  private refreshGeneration = 0;
  private patchGeneration = 0;

  constructor(
    private readonly target: () => LocalChangesContext | null,
    private readonly preferredCopy: { localCopyId: string | null },
    private readonly signal: AbortSignal,
  ) {}

  start() {
    if (!localCopiesApi()) return;
    reaction(
      () => {
        const context = this.target();
        return (
          context && [
            context.connection,
            context.project.id,
            context.request.iid,
            context.request.source_project_id,
            context.request.source_branch,
            context.request.diff_refs?.head_sha ?? context.request.sha,
          ]
        );
      },
      () => {
        this.deactivate();
        this.copies = [];
        this.selectedId = '';
        void this.refresh();
      },
      { signal: this.signal, fireImmediately: true, equals: compareShallow },
    );
    listenForLocalGitRefresh(this.onFocus, this.signal);
  }

  private onFocus = () => {
    if (!this.refreshing) void this.refresh();
  };

  @computed get selectedCopy() {
    return (
      this.copies.find(
        ({ checkout }) => checkout.entry.id === this.selectedId,
      ) ?? this.copies[0]
    );
  }

  @computed get fileCount() {
    return new Set(this.selectedCopy?.changes.map((change) => change.path))
      .size;
  }

  @actionBound async refresh() {
    const api = localCopiesApi();
    const target = this.target();
    const generation = ++this.refreshGeneration;
    if (!api || !target) {
      this.refreshing = false;
      return;
    }
    this.refreshing = true;
    let copies: CopyChanges[] = [];
    try {
      const saved = await api.list(copyScope(target));
      if (saved.ok) {
        const results = await Promise.all(
          saved.value.map(({ id }) => this.inspect(api, target, id)),
        );
        copies = results.filter((copy) => copy !== null);
      }
    } catch {
      // The matching copies are unavailable until the next refresh.
    }
    if (generation !== this.refreshGeneration || this.signal.aborted) return;
    runInAction(() => {
      this.refreshing = false;
      this.copies = copies;
      const preferred = this.selectedId || this.preferredCopy.localCopyId;
      this.selectedId =
        (
          copies.find((copy) => copy.checkout.entry.id === preferred) ??
          copies[0]
        )?.checkout.entry.id ?? '';
      if (!this.selectedCopy) this.deactivate();
      else if (this.active) void this.loadPatches();
    });
  }

  private async inspect(
    api: LocalCopiesApi,
    { connection, project, request }: LocalChangesContext,
    id: string,
  ) {
    const matches = (checkout: LocalCheckout) =>
      matchesRequest(checkout, connection, project, request, this.signal);
    try {
      const inspected = await api.inspect(id);
      if (!inspected.ok || !(await matches(inspected.value))) return null;
      const status = await api.changes(id);
      return status.ok &&
        status.value.changes.length &&
        (await matches(status.value.checkout))
        ? status.value
        : null;
    } catch {
      return null;
    }
  }

  @actionBound toggle() {
    if (this.active) {
      this.deactivate();
      return;
    }
    if (!this.selectedCopy) return;
    this.active = true;
    this.preferredCopy.localCopyId = this.selectedCopy.checkout.entry.id;
    void this.loadPatches();
  }

  @actionBound deactivate() {
    this.patchGeneration++;
    this.active = false;
    this.changes = [];
  }

  @actionBound selectCopy(id: string) {
    if (!this.copies.some(({ checkout }) => checkout.entry.id === id)) return;
    this.selectedId = id;
    this.preferredCopy.localCopyId = id;
    if (this.active) void this.loadPatches();
  }

  @actionBound private async loadPatches() {
    const api = localCopiesApi();
    const copy = this.selectedCopy;
    if (!api || !copy) return;
    const generation = ++this.patchGeneration;
    this.changes = copy.changes.map(getLocalChange);
    const batchSize = 4;
    for (let start = 0; start < copy.changes.length; start += batchSize) {
      const batch = await Promise.all(
        copy.changes
          .slice(start, start + batchSize)
          .map((change) => loadLocalChange(api, copy.checkout, change)),
      );
      if (generation !== this.patchGeneration || this.signal.aborted) return;
      runInAction(() => {
        const changes = this.changes.slice();
        changes.splice(start, batch.length, ...batch);
        this.changes = changes;
      });
    }
  }
}
