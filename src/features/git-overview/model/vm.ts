import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import {
  LocalCopyUiError,
  localError,
  unwrapLocal,
} from '@/features/local-copies/model/context';
import { sourceProjects } from '@/features/local-copies/model/match';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { fetchCachedProject } from '@/shared/api/gitlab/queries/projects/cache';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
import type { GitOperation } from '@/shared/lib/local-copies/sync';
import type { LocalCheckout } from '@/shared/lib/local-copies/types';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { agentContext, type CopyRow, canPull, processCopies } from './overview';

import { CopyPicker } from './picker';

type Change = Extract<GitOperation, { kind: 'delete' | 'switch' | 'create' }>;
export class GitOverviewVM extends WorkspaceVM {
  readonly picker = new CopyPicker(this);
  readonly dialog = createRef<HTMLDialogElement>();
  readonly selected = observable.set<string>();
  @observableRef accessor rows: CopyRow[] = [];
  @observableRef accessor pending: { row: CopyRow; operation: Change } | null =
    null;
  @observableRef accessor batch: CopyRow[] = [];
  @observable accessor busy = false;
  @observable accessor filter = '';
  @observable accessor error = '';
  @observable accessor incomingOnly = false;
  private readonly api = localCopiesApi();
  get available() {
    return !!this.api?.entries && !!this.api.sync;
  }
  get visible() {
    const query = this.filter.trim().toLowerCase();
    return this.rows.filter(
      ({ entry, snapshot }) =>
        (!this.incomingOnly || snapshot?.upstream?.behind) &&
        [entry.path, snapshot?.checkout.branch, snapshot?.latest].some((s) =>
          s?.toLowerCase().includes(query),
        ),
    );
  }
  get chosen() {
    return this.visible.filter((row) => this.selected.has(row.entry.id));
  }
  get updatable() {
    return this.chosen.filter(canPull);
  }
  @actionBound reviewBatch() {
    this.batch = this.updatable;
  }
  @actionBound clearBatch() {
    this.batch = [];
  }
  get context() {
    return agentContext(this.chosen.length ? this.chosen : this.visible);
  }

  @actionBound toggle(id: string) {
    if (!this.selected.delete(id)) this.selected.add(id);
  }
  @actionBound open() {
    this.picker.reset();
    this.dialog.current?.showModal();
    if (!this.busy) void this.run();
  }
  @actionBound close() {
    this.pending = null;
    this.batch = [];
    this.dialog.current?.close();
  }
  @actionBound openFiles(row: CopyRow) {
    const { entry } = row;
    this.close();
    this.globals.navigation.tabState.rememberPosition();
    void this.globals.routes.files.open(
      { projectId: String(entry.projectId) },
      {
        mergeQuery: false,
        query: { ...accountQuery(entry.connectionId), localCopy: entry.id },
      },
    );
  }
  @actionBound confirm(row: CopyRow, operation: Change) {
    this.pending = { row, operation };
  }
  private async source(
    expected: LocalCheckout,
    connection: GitLabConnection,
    signal: AbortSignal,
  ) {
    const project = await fetchCachedProject(
      connection,
      expected.entry.projectId,
      signal,
    );
    const sources = await sourceProjects(expected, connection, project, signal);
    const match = sources.find(
      (source) => source.remote === expected.tracking?.remote,
    );
    if (!match) throw new LocalCopyUiError('localCopies.wrongRepository');
    const source =
      match.id === project.id
        ? project
        : await fetchCachedProject(connection, match.id, signal);
    return source;
  }

  @actionBound async run(
    targets?: CopyRow[],
    action: 'fetch' | 'pull' | Change = 'fetch',
  ) {
    const api = this.api;
    const connection = this.globals.stores.settings.activeConnection;
    const signal = this.unmountSignal;
    if (
      !connection ||
      !api?.sync ||
      !api.entries ||
      this.busy ||
      this.picker.busy
    )
      return;
    const sync = api.sync;
    this.pending = null;
    this.batch = [];
    this.busy = true;
    this.error = '';
    try {
      if (!targets) {
        const entries = unwrapLocal(await api.entries(connection.id));
        runInAction(() => {
          this.selected.clear();
          this.rows = entries.map((entry) => ({ entry }));
        });
      }
      await processCopies(
        targets ?? this.rows,
        async (row) => {
          const { entry } = row;
          let next: CopyRow = { entry, snapshot: row.snapshot };
          try {
            if (entry.connectionId !== connection.id)
              throw new LocalCopyUiError('localCopies.checkoutChanged');
            const state =
              row.snapshot ??
              unwrapLocal(await sync(entry.id, { kind: 'status' }));
            next.snapshot = state;

            const expected = state.checkout;
            let operation: GitOperation;
            if (!targets) return;
            if (action === 'fetch') {
              if (!expected.tracking || !expected.head) return;
              const source = await this.source(expected, connection, signal);
              next.defaultBranch = source.default_branch;
              operation = {
                kind: 'fetch',
                expected,
                request: {
                  connectionId: connection.id,
                  projectId: entry.projectId,
                  gitlabUrl: normalizeGitlabBaseUrl(connection.gitlabUrl),
                  token: connection.gitToken,
                  projectPath: source.path_with_namespace,
                },
              };
            } else if (action === 'pull') {
              if (!canPull(row) || !state.upstream) return;
              operation = { kind: 'pull', expected, sha: state.upstream.sha };
            } else operation = action;
            signal.throwIfAborted();
            next.snapshot = unwrapLocal(await sync(entry.id, operation));
            if (
              action === 'fetch' ||
              action === 'pull' ||
              action.kind === 'delete'
            ) {
              next.fetched =
                action === 'fetch' ? new Date().toISOString() : row.fetched;
              next.defaultBranch ??= row.defaultBranch;
            }
          } catch (error) {
            next = {
              entry,
              error:
                targets &&
                (!(error instanceof LocalCopyUiError) ||
                  error.key === 'localCopies.gitFailed')
                  ? t('sync.failed')
                  : localError(error),
              snapshot: next.snapshot,
            };
          } finally {
            if (!signal.aborted)
              runInAction(() => {
                this.rows = this.rows.map((old) =>
                  old.entry.id === entry.id ? next : old,
                );
              });
          }
        },
        signal,
      );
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
}
