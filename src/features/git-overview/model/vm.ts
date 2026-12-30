import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  LocalCopyUiError,
  localError,
  unwrapLocal,
} from '@/features/local-copies/model/context';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
import type { GitOperation } from '@/shared/lib/local-copies/sync';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { BranchCleanup } from './cleanup/cleanup';
import { branchTotal, mergedBranches, syncedDefault } from './cleanup/plan';
import { BranchComparison } from './comparison/state';
import {
  canDeleteBranch,
  canFetch,
  type GitFilter,
  matchesFilter,
  matchesQuery,
  type SortColumn,
  type SortOrder,
  sortRows,
} from './list';
import {
  agentContext,
  type CopyRow,
  canPull,
  processCopies,
  sameEntry,
} from './overview';
import { CopyPicker } from './picker/state';
import {
  currentBatch,
  PullBatch,
  sameScope,
  verifiedCheckout,
} from './updates/batch';
import {
  type OverviewPosition,
  type OverviewSession,
  overviewSession,
} from './updates/session';
import { checkSources, operationError } from './updates/source';

type Change = Extract<GitOperation, { kind: 'delete' | 'switch' | 'create' }>;
type Action = 'status' | 'fetch' | Change;
type Review =
  | { kind: 'pull'; rows: CopyRow[]; skipped: number }
  | { kind: 'branch'; row: CopyRow; operation: Change }
  | { kind: 'forget'; row: CopyRow };

export class GitOverviewVM extends WorkspaceVM {
  readonly picker = new CopyPicker(this);
  readonly selected = observable.set<string>();
  @observableRef accessor rows: CopyRow[] = [];
  @observableRef accessor pending: Review | null = null;
  @observableRef accessor cleanup: BranchCleanup | undefined;
  @observableRef accessor order: SortOrder | null = null;
  @observable accessor inspectedId: string | null = null;
  @observable accessor section: 'commits' | 'branches' = 'commits';
  @observable accessor branchFilter = '';
  @observable accessor restoring = false;
  position: OverviewPosition = {
    table: 0,
    content: 0,
    dialog: 0,
    page: 0,
    trigger: 'details',
  };
  @observable accessor busy = false;
  @observable accessor filter = '';
  @observable accessor category: GitFilter = 'all';
  @observable accessor selectionCleared = false;
  @observable accessor error = '';
  @observable accessor scanned = '';
  @observable accessor result = '';
  @observable accessor activity: GitOperation['kind'] = 'status';
  @observable accessor total = 0;
  @observable accessor completed = 0;
  @observableRef accessor update: PullBatch | null = null;
  private readonly api = localCopiesApi();
  readonly comparison = new BranchComparison(this.api);
  private session?: OverviewSession;

  willMount() {
    if (!this.available) return;
    const settings = this.globals.stores.settings;
    this.session = overviewSession(settings);
    this.restoring = !!this.session?.view;
    void this.initialize(currentBatch(settings));
  }

  willUnmount() {
    this.comparison.close();
    this.cleanup?.stop();
    if (this.restoring || (!this.scanned && !this.rows.length)) return;
    this.session?.remember(
      {
        filter: this.filter,
        category: this.category,
        order: this.order,
        inspectedId: this.inspectedId,
        section: this.section,
        branchFilter: this.branchFilter,
        selected: [...this.selected],
        position: { ...this.position },
      },
      this.rows,
    );
  }

  private async initialize(batch: PullBatch | null) {
    if (batch) await this.follow(batch, true);
    else await this.run();
    if (this.unmountSignal.aborted) return;
    runInAction(() => {
      const view = this.session?.view;
      if (view && this.session && this.scanned) {
        const session = this.session;
        this.rows = this.rows.map((row) => session.restore(row));
        this.filter = view.filter;
        this.category = view.category;
        this.order = view.order;
        for (const id of view.selected) this.selected.add(id);
        this.inspectedId = view.inspectedId;
        this.keepVisibleSelection();
        this.position = { ...view.position };
        if (this.inspected?.snapshot?.checkout.head) {
          this.section = view.section;
          this.branchFilter = view.branchFilter;
        }
      }
      this.restoring = false;
    });
  }

  get available() {
    return (
      !!this.api?.entries &&
      !!this.api.sync &&
      !!this.globals.stores.settings.activeConnection
    );
  }

  get canForget() {
    return !!this.api?.forget;
  }

  @computed get inspected() {
    return this.rows.find((row) => row.entry.id === this.inspectedId);
  }

  @computed get matches() {
    const query = this.filter.trim().toLowerCase();
    return this.rows.filter((row) => matchesQuery(row, query));
  }

  @computed get visible() {
    const rows = this.matches.filter((row) =>
      matchesFilter(row, this.category),
    );
    return this.order ? sortRows(rows, this.order) : rows;
  }

  @computed get chosen() {
    return this.visible.filter((row) => this.selected.has(row.entry.id));
  }

  @computed get targets() {
    return this.chosen.length ? this.chosen : this.visible;
  }

  @computed get fetchable() {
    return this.targets.filter(canFetch);
  }

  @computed get updatable() {
    return this.targets.filter(canPull);
  }

  @computed get candidates() {
    return mergedBranches(this.targets);
  }

  @computed get mergedCount() {
    return branchTotal(this.candidates);
  }

  @actionBound openCleanup() {
    const connection = this.globals.stores.settings.activeConnection;
    if (
      !connection ||
      this.busy ||
      this.picker.busy ||
      this.pending ||
      this.cleanup ||
      !this.mergedCount
    )
      return;
    this.cleanup = new BranchCleanup(this.candidates, connection);
  }

  @actionBound closeCleanup() {
    if (this.cleanup?.phase !== 'running') this.cleanup = undefined;
  }

  @actionBound async removeMerged() {
    const cleanup = this.cleanup;
    const active = this.globals.stores.settings.activeConnection;
    const signal = this.unmountSignal;
    if (cleanup?.phase !== 'confirm' || !active || this.busy || signal.aborted)
      return;
    const connection = { ...active };
    this.busy = true;
    this.activity = 'delete';
    this.result = this.error = '';
    this.total = cleanup.total;
    this.completed = 0;
    try {
      await cleanup.run(
        () =>
          signal.aborted
            ? undefined
            : this.globals.stores.settings.activeConnection,
        async (row, operation) => {
          // Start a fresh metadata check for each branch. A default may
          // change in a fork while a long-running cleanup is in progress.
          const next = await this.apply(
            row,
            operation,
            connection,
            signal,
            checkSources(connection, signal),
          );
          if (!signal.aborted)
            runInAction(() => {
              this.completed++;
              this.rows = this.rows.map((existing) =>
                existing.entry.id === row.entry.id ? next : existing,
              );
            });
          return next;
        },
      );
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.busy = false;
          this.keepVisibleSelection();
          this.result = t('sync.cleanupResult', {
            removed: cleanup.removed,
            total: cleanup.total,
          });
        });
    }
  }

  @computed get context() {
    return agentContext(this.targets);
  }

  @computed get lastFetch() {
    return this.rows.reduce(
      (latest, row) =>
        row.fetched && row.fetched > latest ? row.fetched : latest,
      '',
    );
  }

  @actionBound sort(column: SortColumn) {
    const descending = ['behind', 'ahead', 'latest'].includes(column);
    if (this.order?.column !== column) this.order = { column, descending };
    else
      this.order =
        this.order.descending === descending
          ? { column, descending: !descending }
          : null;
  }

  @actionBound setFilter(filter: string, category: GitFilter = this.category) {
    this.filter = filter;
    this.category = category;
    this.selectionCleared = false;
    this.keepVisibleSelection();
  }

  private keepVisibleSelection() {
    const ids = new Set(this.visible.map((row) => row.entry.id));
    const hadSelection = this.selected.size > 0;
    for (const id of this.selected) if (!ids.has(id)) this.selected.delete(id);
    if (hadSelection && !this.selected.size && ids.size)
      this.selectionCleared = true;
    if (this.inspectedId && !ids.has(this.inspectedId)) this.inspectedId = null;
  }

  @actionBound toggle(id: string) {
    this.selectionCleared = false;
    if (!this.selected.delete(id)) this.selected.add(id);
  }

  @actionBound selectAll(checked: boolean) {
    this.selectionCleared = false;
    this.selected.clear();
    if (checked)
      for (const row of this.visible) this.selected.add(row.entry.id);
  }

  @actionBound inspect(
    id: string | null,
    section: 'commits' | 'branches' = 'commits',
  ) {
    if (this.inspectedId !== id) {
      this.comparison.close();
      this.branchFilter = '';
      this.position.content = 0;
      this.position.dialog = 0;
      this.position.files = undefined;
      if (id)
        this.position.trigger = section === 'branches' ? 'branches' : 'details';
    }
    this.inspectedId = id;
    this.section = section;
  }

  @actionBound openFiles(row: CopyRow, inspector = false) {
    const { entry } = row;
    this.position.files = { id: entry.id, inspector };
    this.globals.navigation.tabState.rememberPosition();
    void this.globals.routes.files.open(
      { projectId: String(entry.projectId) },
      {
        mergeQuery: false,
        query: { ...accountQuery(entry.connectionId), localCopy: entry.id },
      },
    );
  }

  @actionBound reviewBatch(rows = this.targets) {
    const eligible = rows.filter(canPull);
    if (eligible.length)
      this.confirm({
        kind: 'pull',
        rows: eligible,
        skipped: rows.length - eligible.length,
      });
  }

  @actionBound confirm(review: Review) {
    if (this.busy || this.picker.busy || this.pending || this.cleanup) return;
    this.pending = review;
  }

  @actionBound async accept() {
    const review = this.pending;
    if (!review || this.busy) return;
    this.pending = null;
    if (review.kind === 'pull') {
      const settings = this.globals.stores.settings;
      if (!settings.activeConnection || !this.api?.sync) return;
      return this.follow(
        currentBatch(settings) ??
          new PullBatch(settings, review.rows, this.api.sync),
        false,
      );
    }
    if (review.kind === 'branch')
      return this.run([review.row], review.operation);
    if (!this.api?.forget) return;
    this.busy = true;
    this.error = '';
    try {
      unwrapLocal(await this.api.forget(review.row.entry.id));
      runInAction(() => {
        this.inspectedId = null;
        this.rows = this.rows.filter(
          (row) => row.entry.id !== review.row.entry.id,
        );
        this.keepVisibleSelection();
      });
    } catch (error) {
      runInAction(() => {
        this.error = localError(error);
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }

  @actionBound private async follow(batch: PullBatch, resume: boolean) {
    this.update = batch;
    this.selectionCleared = false;
    this.busy = true;
    this.activity = 'pull';
    this.total = batch.total;
    this.result = '';
    this.error = '';
    const rows = await batch.done;
    if (this.unmountSignal.aborted) return;
    runInAction(() => {
      this.busy = false;
      this.update = null;
    });
    if (resume) {
      this.session?.record(rows);
      await this.run();
    }
    if (this.unmountSignal.aborted) return;
    batch.acknowledge();
    const results = new Map(rows.map((row) => [row.entry.id, row]));
    const failures = rows.filter((row) => row.error).length;
    runInAction(() => {
      this.rows = this.rows.map((row) => {
        const updated = results.get(row.entry.id);
        if (!updated) return row;
        if (!resume) return updated;
        return updated.error ? { ...row, error: updated.error } : row;
      });
      this.keepVisibleSelection();
      this.result = t('sync.updated', {
        success: batch.total - failures,
        total: batch.total,
      });
      if (failures) this.error = t('sync.failures', { total: failures });
    });
  }

  private async apply(
    row: CopyRow,
    action: Action,
    connection: GitLabConnection,
    signal: AbortSignal,
    sourceFor: ReturnType<typeof checkSources>,
  ): Promise<CopyRow> {
    const { entry } = row;
    const verifyAccount = () => {
      const active = this.globals.stores.settings.activeConnection;
      if (!active || !sameScope(active, connection))
        throw new LocalCopyUiError('localCopies.checkoutChanged');
    };
    const sync = this.api!.sync!;
    const next: CopyRow = { entry };
    try {
      if (entry.connectionId !== connection.id)
        throw new LocalCopyUiError('localCopies.checkoutChanged');
      if (action === 'status') {
        next.snapshot = unwrapLocal(await sync(entry.id, { kind: 'status' }));
        return next;
      }
      verifyAccount();
      const state = row.snapshot;
      if (!state) throw new LocalCopyUiError('localCopies.checkoutChanged');
      next.snapshot = state;
      const expected = state.checkout;
      if (!sameEntry(expected.entry, entry))
        throw new LocalCopyUiError('localCopies.checkoutChanged');
      let operation: GitOperation;
      if (action === 'fetch') {
        if (!canFetch(row)) return row;
        const { source, defaults } = await sourceFor(
          expected,
          row.sourceProjectId,
        );
        Object.assign(next, defaults);
        operation = {
          kind: 'fetch',
          expected,
          request: {
            connectionId: connection.id,
            projectId: entry.projectId,
            gitlabUrl: normalizeGitlabBaseUrl(connection.gitlabUrl),
            token: connection.gitToken,
            projectPath: source.path_with_namespace,
            sshUrl: source.ssh_url_to_repo,
          },
        };
      } else if (action.kind === 'delete') {
        const branch = state.branches.find(
          (b) => b.name === action.branch && b.sha === action.sha,
        );
        if (
          !branch ||
          !canDeleteBranch(row, branch) ||
          state.dirty ||
          JSON.stringify(expected) !== JSON.stringify(action.expected)
        )
          throw new LocalCopyUiError('localCopies.checkoutChanged');
        const { defaults } = await sourceFor(expected, row.sourceProjectId);
        const checked = { ...row, ...defaults };
        if (
          !canDeleteBranch(checked, branch) ||
          (action.syncedHead !== undefined &&
            (!syncedDefault(checked) || action.syncedHead !== expected.head))
        )
          throw new LocalCopyUiError('localCopies.checkoutChanged');
        Object.assign(next, defaults);
        operation = action;
      } else operation = action;
      signal.throwIfAborted();
      verifyAccount();
      next.snapshot = unwrapLocal(await sync(entry.id, operation));
      if (action === 'fetch') {
        if (JSON.stringify(expected) !== JSON.stringify(next.snapshot.checkout))
          throw new LocalCopyUiError('localCopies.checkoutChanged');
        next.fetched = new Date().toISOString();
      } else if (action.kind === 'delete') {
        if (
          !verifiedCheckout(row, next.snapshot) ||
          next.snapshot.branches.some((branch) => branch.name === action.branch)
        )
          throw new LocalCopyUiError('localCopies.checkoutChanged');
        next.fetched = row.fetched;
      }
      return next;
    } catch (error) {
      return {
        entry,
        snapshot: next.snapshot,
        sourceProjectId: row.sourceProjectId,
        error:
          action === 'status'
            ? localError(error)
            : operationError(
                error,
                action === 'fetch' ? next.snapshot?.checkout : undefined,
              ),
      };
    }
  }

  @actionBound async run(
    targets?: CopyRow[],
    action: Exclude<Action, 'status'> = 'fetch',
  ) {
    const api = this.api;
    const active = this.globals.stores.settings.activeConnection;
    const signal = this.unmountSignal;
    if (
      !active ||
      !api?.sync ||
      !api.entries ||
      this.busy ||
      this.picker.busy ||
      this.cleanup ||
      signal.aborted
    )
      return;
    const connection = { ...active };
    this.completed = 0;
    this.selectionCleared = false;
    this.total = targets?.length ?? 0;
    this.activity = !targets
      ? 'status'
      : typeof action === 'string'
        ? action
        : action.kind;
    this.busy = true;
    this.error = '';
    this.result = '';
    let failures = 0;
    try {
      if (!targets) {
        const entries = unwrapLocal(await api.entries(connection.id));
        signal.throwIfAborted();
        runInAction(() => {
          this.total = entries.length;
          const old = new Map(this.rows.map((row) => [row.entry.id, row]));
          this.rows = entries.map((entry) => {
            const previous = old.get(entry.id);
            return previous && sameEntry(previous.entry, entry)
              ? previous
              : { entry };
          });
          if (!this.inspected) this.inspectedId = null;
        });
      }
      const sourceFor = checkSources(connection, signal);
      await processCopies(
        targets ?? this.rows,
        async (row) => {
          const next = await this.apply(
            row,
            targets ? action : 'status',
            connection,
            signal,
            sourceFor,
          );
          if (signal.aborted) return;
          if (next.error) failures++;
          runInAction(() => {
            this.completed++;
            this.rows = this.rows.map((old) =>
              old.entry.id === row.entry.id ? next : old,
            );
          });
        },
        signal,
      );
      if (signal.aborted) return;
      runInAction(() => {
        if (!targets) this.scanned = new Date().toISOString();
        if (targets && failures)
          this.error = t('sync.failures', { total: failures });
      });
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = localError(error);
        });
    } finally {
      runInAction(() => {
        this.busy = false;
        this.keepVisibleSelection();
      });
    }
  }
}
